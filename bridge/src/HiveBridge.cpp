#include "hive/HiveBridge.hpp"
#include "crow_all.h"
#include <iostream>
#include <unordered_set>

namespace hive {

struct HiveBridge::Impl {
    crow::SimpleApp app;
    std::unordered_set<crow::websocket::connection*> connections;
    std::mutex mtx;
};

HiveBridge::HiveBridge(std::shared_ptr<SimEngine> simEngine, int port)
    : m_simEngine(std::move(simEngine)), m_port(port), m_running(false), m_impl(std::make_unique<Impl>()) {
    
    CROW_WEBSOCKET_ROUTE(m_impl->app, "/hive")
      .onopen([this](crow::websocket::connection& conn) {
          std::lock_guard<std::mutex> lock(m_impl->mtx);
          m_impl->connections.insert(&conn);
      })
      .onclose([this](crow::websocket::connection& conn, const std::string& reason) {
          std::lock_guard<std::mutex> lock(m_impl->mtx);
          m_impl->connections.erase(&conn);
      })
      .onmessage([this](crow::websocket::connection& /*conn*/, const std::string& data, bool is_binary) {
          if (is_binary) return; // We expect JSON text

          try {
              auto x = crow::json::load(data);
              if (!x) return;
              if (x.has("type")) {
                  ControlCommand cmd;
                  cmd.type = x["type"].s();
                  if (x.has("payload")) {
                      std::ostringstream os;
                      os << x["payload"];
                      cmd.payload = os.str();
                  }
                  std::lock_guard<std::mutex> lock(m_commandMutex);
                  m_commandQueue.push(cmd);
              }
          } catch (...) {
              // Ignore parsing errors for robust bridging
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
    // Run the Crow application
    m_impl->app.port(m_port).multithreaded().run();
}

void HiveBridge::broadcastSnapshot(uint64_t tick, double timestamp, const std::vector<DroneState>& states) {
    std::lock_guard<std::mutex> lock(m_impl->mtx);
    if (m_impl->connections.empty()) {
        return; // Nobody is listening
    }

    crow::json::wvalue root;
    root["tick"] = tick;
    root["timestamp"] = timestamp;

    // Crow JSON wvalue arrays can be built using std::vector of wvalue or simply by indexing.
    // It's sometimes safer to just use a std::vector<crow::json::wvalue> and assign it.
    std::vector<crow::json::wvalue> dronesList;
    dronesList.reserve(states.size());
    
    for (const auto& state : states) {
        crow::json::wvalue d;
        d["id"] = state.id;
        
        crow::json::wvalue pos;
        pos[0] = state.position.x;
        pos[1] = state.position.y;
        pos[2] = state.position.z;
        d["pos"] = std::move(pos);

        crow::json::wvalue vel;
        vel[0] = state.velocity.x;
        vel[1] = state.velocity.y;
        vel[2] = state.velocity.z;
        d["vel"] = std::move(vel);
        
        d["state"] = static_cast<int>(state.state);
        d["battery"] = state.battery;
        
        dronesList.push_back(std::move(d));
    }
    
    // Assign array to key
    root["drones"] = std::move(dronesList);
    std::string msg = root.dump();

    for (auto* conn : m_impl->connections) {
        conn->send_text(msg);
    }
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

} // namespace hive
