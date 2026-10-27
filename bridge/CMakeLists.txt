# bridge/CMakeLists.txt

add_library(hive_bridge STATIC src/HiveBridge.cpp)

# bridge needs crow_all.h and core headers
target_include_directories(hive_bridge PUBLIC include)

# Because bridge depends on core (for SimEngine, DroneState) and uses crow
# and networking/threading. We need to link appropriately.
find_package(Threads REQUIRED)
target_link_libraries(hive_bridge PUBLIC hive_core Threads::Threads)

add_executable(hive_server tools/hive_server.cpp)
target_link_libraries(hive_server PRIVATE hive_bridge hive_core)
