# bridge/CMakeLists.txt

add_library(hive_bridge STATIC
    src/HiveProtocol.cpp
    src/HiveBridge.cpp
)

# bridge needs crow_all.h and core headers (including nlohmann/json.hpp)
target_include_directories(hive_bridge PUBLIC include)

find_package(Threads REQUIRED)
target_link_libraries(hive_bridge PUBLIC hive_core Threads::Threads)

add_executable(hive_server tools/hive_server.cpp)
target_link_libraries(hive_server PRIVATE hive_bridge hive_core)

add_executable(hive_bench tools/hive_bench.cpp)
target_link_libraries(hive_bench PRIVATE hive_bridge hive_core)
