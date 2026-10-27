# core/CMakeLists.txt

add_library(hive_core STATIC    src/Environment.cpp
    src/Motion.cpp
    src/Coordinator.cpp
    src/Avoider.cpp
    src/DroneAgent.cpp
    src/SimEngine.cpp
    src/InProcessMessageBus.cpp
    src/Metrics.cpp
    src/ThreadedAgentRunner.cpp
    src/UdpMessageBus.cpp
    src/FaultInjector.cpp
    src/Replay.cpp
    src/SensorSuite.cpp
    src/SpatialPartition.cpp)
target_include_directories(hive_core
    PUBLIC
        $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>)
