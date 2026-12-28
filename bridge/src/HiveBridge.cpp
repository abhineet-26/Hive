#include "hive/HiveBridge.hpp"
#include "crow_all.h"
#include <nlohmann/json.hpp>
#include <unordered_set>

namespace hive {

struct HiveBridge::Impl {
    crow::SimpleApp app;
    std::unordered_set<crow::websocket::connection*> connections;
    mutable std::mutex mtx;
};

HiveBridge::HiveBridge(std::shared_ptr<SimEngine> simEngine, int port)
    : m_simEngine(std::move(simEngine)),
      m_port(port),
      m_running(false),
      m_impl(std::make_unique<Impl>()) {

    CROW_ROUTE(m_impl->app, "/health").methods(crow::HTTPMethod::GET)([this]() {
        nlohmann::json body = {
            { "status", "ok" },
            { "protocolVersion", PROTOCOL_VERSION },
            { "wsRoute", WS_ROUTE },
            { "port", m_port },
            { "clients", connectedClientCount() }
        };
        crow::response res(200, body.dump());
        res.set_header("Content-Type", "application/json");
        res.set_header("Access-Control-Allow-Origin", "*");
        return res;
    });

    CROW_WEBSOCKET_ROUTE(m_impl->app, "/ws")
      .onopen([this](crow::websocket::connection& conn) {
          std::lock_guard<std::mutex> lock(m_impl->mtx);
          m_impl->connections.insert(&conn);
      })
      .onclose([this](crow::websocket::connection& conn, const std::string& /*reason*/) {
          std::lock_guard<std::mutex> lock(m_impl->mtx);
          m_impl->connections.erase(&conn);
      })
      .onmessage([this](crow::websocket::connection& conn, const std::string& data, bool is_binary) {
          if (is_binary) {
              auto res = CommandResult::reject("", "", "INVALID_JSON", "binary frames are not supported");
              conn.send_text(protocol::serializeCommandResult(res));
              return;
          }
          auto rejection = handleRawMessage(data);
          if (rejection.has_value()) {
              conn.send_text(protocol::serializeCommandResult(*rejection));
          }
      });
}

HiveBridge::~HiveBridge() {
    stop();
}

void HiveBridge::start() {
    if (m_running) return;
    m_running = true;
    m_serverThread = std::thread(&HiveBridge::serverLoop, this);
}

void HiveBridge::stop() {
    if (!m_running) return;
    m_impl->app.stop();
    m_running = false;
    if (m_serverThread.joinable()) {
        m_serverThread.join();
    }
}

void HiveBridge::serverLoop() {
    m_impl->app.port(m_port).loglevel(crow::LogLevel::Warning).multithreaded().run();
}

std::optional<CommandResult> HiveBridge::handleRawMessage(const std::string& rawJson) {
    auto outcome = protocol::parseAndValidateCommand(rawJson);
    if (!outcome.ok) {
        return outcome.errorResult;
    }
    std::lock_guard<std::mutex> lock(m_commandMutex);
    m_commandQueue.push(std::move(outcome.command));
    return std::nullopt;
}

void HiveBridge::broadcastText(const std::string& msg) {
    std::lock_guard<std::mutex> lock(m_impl->mtx);
    for (auto* conn : m_impl->connections) {
        conn->send_text(msg);
    }
}

void HiveBridge::broadcastSnapshot(const BridgeSnapshot& snapshot) {
    if (connectedClientCount() == 0) {
        return;
    }
    // Serialize outside the connection mutex (HIVE_RULES.md §3.7).
    std::string msg = protocol::serializeSnapshot(snapshot);
    broadcastText(msg);
}

void HiveBridge::broadcastCommandResult(const CommandResult& result) {
    if (connectedClientCount() == 0) {
        return;
    }
    std::string msg = protocol::serializeCommandResult(result);
    broadcastText(msg);
}

bool HiveBridge::hasCommands() const {
    std::lock_guard<std::mutex> lock(m_commandMutex);
    return !m_commandQueue.empty();
}

ControlCommand HiveBridge::popCommand() {
    std::lock_guard<std::mutex> lock(m_commandMutex);
    if (m_commandQueue.empty()) {
        return {};
    }
    auto cmd = m_commandQueue.front();
    m_commandQueue.pop();
    return cmd;
}

size_t HiveBridge::connectedClientCount() const {
    std::lock_guard<std::mutex> lock(m_impl->mtx);
    return m_impl->connections.size();
}

} // namespace hive
