cmake_minimum_required(VERSION 3.14)
project(HIVE CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(HIVE_SANITIZE "Enable sanitizers" OFF)
set(HIVE_SANITIZE_TYPE "asan" CACHE STRING "Type of sanitizer to use: asan, tsan, ubsan")

if(HIVE_SANITIZE)
    if(HIVE_SANITIZE_TYPE STREQUAL "asan")
        add_compile_options(-fsanitize=address -fno-omit-frame-pointer)
        add_link_options(-fsanitize=address)
    elseif(HIVE_SANITIZE_TYPE STREQUAL "tsan")
        add_compile_options(-fsanitize=thread -fno-omit-frame-pointer)
        add_link_options(-fsanitize=thread)
    elseif(HIVE_SANITIZE_TYPE STREQUAL "ubsan")
        add_compile_options(-fsanitize=undefined -fno-omit-frame-pointer)
        add_link_options(-fsanitize=undefined)
    endif()
endif()

include(FetchContent)
FetchContent_Declare(
  googletest
  GIT_REPOSITORY https://github.com/google/googletest.git
  GIT_TAG        v1.14.0
)
# For Windows: Prevent overriding the parent project's compiler/linker settings
set(gtest_force_shared_crt ON CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(googletest)

add_subdirectory(core)
add_subdirectory(bridge)
enable_testing()
add_subdirectory(tests)
