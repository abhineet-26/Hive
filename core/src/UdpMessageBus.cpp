#include "hive/UdpMessageBus.hpp"
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <fcntl.h>
#include <cstring>
#include <iostream>
#include <stdexcept>

namespace hive {

UdpMessageBus::UdpMessageBus(const std::string& multicastGroup, int port)
    : m_multicastGroup(multicastGroup), m_port(port) {
    
    m_socket = socket(AF_INET, SOCK_DGRAM, 0);
    if (m_socket < 0) {
        throw std::runtime_error("Failed to create UDP socket");
    }

    // Allow multiple agents (instances) on the same machine to bind to the same port
    int reuse = 1;
    if (setsockopt(m_socket, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof(reuse)) < 0) {
        throw std::runtime_error("Failed to set SO_REUSEADDR");
    }
#ifdef SO_REUSEPORT
    if (setsockopt(m_socket, SOL_SOCKET, SO_REUSEPORT, &reuse, sizeof(reuse)) < 0) {
        throw std::runtime_error("Failed to set SO_REUSEPORT");
    }
#endif

    // Bind to the port on any interface
    sockaddr_in localAddr{};
    localAddr.sin_family = AF_INET;
    localAddr.sin_addr.s_addr = htonl(INADDR_ANY);
    localAddr.sin_port = htons(m_port);

    if (bind(m_socket, (struct sockaddr*)&localAddr, sizeof(localAddr)) < 0) {
        close(m_socket);
        throw std::runtime_error("Failed to bind UDP socket");
    }

    // Join the multicast group
    ip_mreq mreq{};
    mreq.imr_multiaddr.s_addr = inet_addr(m_multicastGroup.c_str());
    mreq.imr_interface.s_addr = htonl(INADDR_ANY);

    if (setsockopt(m_socket, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mreq, sizeof(mreq)) < 0) {
        // Fallback to loopback if default interface doesn't support multicast
        mreq.imr_interface.s_addr = inet_addr("127.0.0.1");
        if (setsockopt(m_socket, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mreq, sizeof(mreq)) < 0) {
            close(m_socket);
            throw std::runtime_error("Failed to join multicast group");
        }
        // Force outbound multicast packets to use this loopback interface
        setsockopt(m_socket, IPPROTO_IP, IP_MULTICAST_IF, &mreq.imr_interface, sizeof(mreq.imr_interface));
    }

    // Ensure loopback is enabled so agents in the same process/machine hear each other
    int loop = 1;
    if (setsockopt(m_socket, IPPROTO_IP, IP_MULTICAST_LOOP, &loop, sizeof(loop)) < 0) {
        close(m_socket);
        throw std::runtime_error("Failed to enable multicast loopback");
    }

    // Set non-blocking so receive() doesn't block the tick
    int flags = fcntl(m_socket, F_GETFL, 0);
    if (flags == -1) flags = 0;
    fcntl(m_socket, F_SETFL, flags | O_NONBLOCK);
}

UdpMessageBus::~UdpMessageBus() {
    if (m_socket >= 0) {
        close(m_socket);
    }
}

void UdpMessageBus::send(const Message& msg) {
    std::vector<uint8_t> buffer = serialize(msg);

    sockaddr_in destAddr{};
    destAddr.sin_family = AF_INET;
    destAddr.sin_addr.s_addr = inet_addr(m_multicastGroup.c_str());
    destAddr.sin_port = htons(m_port);

    sendto(m_socket, buffer.data(), buffer.size(), 0, (struct sockaddr*)&destAddr, sizeof(destAddr));
}

std::vector<Message> UdpMessageBus::receive(uint32_t receiverId) {
    std::vector<Message> messages;
    uint8_t buffer[65536]; // Max UDP packet size

    while (true) {
        ssize_t bytesRead = recv(m_socket, buffer, sizeof(buffer), 0);
        if (bytesRead < 0) {
            // EAGAIN or EWOULDBLOCK means no more data available
            break;
        }

        std::vector<uint8_t> data(buffer, buffer + bytesRead);
        Message msg;
        if (deserialize(data, msg)) {
            // Do not process messages we sent ourselves
            if (msg.senderId != receiverId) {
                messages.push_back(msg);
            }
        }
    }
    return messages;
}

std::vector<uint8_t> UdpMessageBus::serialize(const Message& msg) {
    uint32_t payloadSize = static_cast<uint32_t>(msg.payload.size());
    size_t totalSize = 40 + payloadSize;
    std::vector<uint8_t> buffer(totalSize);

    size_t offset = 0;
    std::memcpy(buffer.data() + offset, &msg.version, sizeof(uint32_t)); offset += 4;
    std::memcpy(buffer.data() + offset, &msg.senderId, sizeof(uint32_t)); offset += 4;
    std::memcpy(buffer.data() + offset, &msg.sequence, sizeof(uint64_t)); offset += 8;
    std::memcpy(buffer.data() + offset, &msg.simulationTick, sizeof(uint64_t)); offset += 8;
    std::memcpy(buffer.data() + offset, &msg.timestamp, sizeof(double)); offset += 8;
    
    uint32_t typeInt = static_cast<uint32_t>(msg.type);
    std::memcpy(buffer.data() + offset, &typeInt, sizeof(uint32_t)); offset += 4;
    std::memcpy(buffer.data() + offset, &payloadSize, sizeof(uint32_t)); offset += 4;

    if (payloadSize > 0) {
        std::memcpy(buffer.data() + offset, msg.payload.data(), payloadSize);
    }
    return buffer;
}

bool UdpMessageBus::deserialize(const std::vector<uint8_t>& data, Message& msg) {
    if (data.size() < 40) return false;

    size_t offset = 0;
    std::memcpy(&msg.version, data.data() + offset, sizeof(uint32_t)); offset += 4;
    std::memcpy(&msg.senderId, data.data() + offset, sizeof(uint32_t)); offset += 4;
    std::memcpy(&msg.sequence, data.data() + offset, sizeof(uint64_t)); offset += 8;
    std::memcpy(&msg.simulationTick, data.data() + offset, sizeof(uint64_t)); offset += 8;
    std::memcpy(&msg.timestamp, data.data() + offset, sizeof(double)); offset += 8;

    uint32_t typeInt;
    std::memcpy(&typeInt, data.data() + offset, sizeof(uint32_t)); offset += 4;
    msg.type = static_cast<MessageType>(typeInt);

    uint32_t payloadSize;
    std::memcpy(&payloadSize, data.data() + offset, sizeof(uint32_t)); offset += 4;

    if (data.size() < 40 + payloadSize) {
        return false; // Malformed packet
    }

    msg.payload.resize(payloadSize);
    if (payloadSize > 0) {
        std::memcpy(msg.payload.data(), data.data() + offset, payloadSize);
    }

    return true;
}

} // namespace hive
