add_executable(hive_tests 
    test_foundation.cpp
    ../core/tests/test_vec3.cpp
    ../core/tests/test_dronestate.cpp
    ../core/tests/test_environment.cpp
    ../core/tests/test_motion.cpp
    ../core/tests/test_coordinator.cpp
    ../core/tests/test_avoider.cpp
    ../core/tests/test_droneagent.cpp
    ../core/tests/test_simengine.cpp
    ../core/tests/test_messagebus.cpp
    ../core/tests/test_metrics.cpp
    ../core/tests/test_metrics_concurrent.cpp
    ../core/tests/test_threaded_agent.cpp
    ../core/tests/test_scenario_leader_failure.cpp
    ../core/tests/test_scenario_collision_stress.cpp
    ../core/tests/test_scenario_network_failure.cpp
    ../core/tests/test_udp_messagebus.cpp
    ../core/tests/test_fault_injector.cpp
    ../core/tests/test_replay.cpp
    ../core/tests/test_faults.cpp
    ../bridge/tests/test_bridge.cpp
    ../bridge/tests/test_protocol_contract.cpp
)

target_include_directories(hive_tests PRIVATE ../core/include ../bridge/include)
target_link_libraries(hive_tests PRIVATE hive_core hive_bridge GTest::gtest_main)

add_executable(sim_console_harness ../core/tools/sim_console_harness.cpp)
target_include_directories(sim_console_harness PRIVATE ../core/include)
target_link_libraries(sim_console_harness PRIVATE hive_core)


include(GoogleTest)
gtest_discover_tests(hive_tests)
