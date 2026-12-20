cmake_minimum_required(VERSION 3.24)
project(snab LANGUAGES C CXX)

set(deps "${CMAKE_BINARY_DIR}/deps")
file(MAKE_DIRECTORY "${deps}")

function(download name url checksum)
  file(DOWNLOAD "${url}" "${deps}/${name}"
    EXPECTED_HASH "SHA256=${checksum}" TLS_VERIFY ON TIMEOUT 90)
endfunction()

download(httplib.h https://raw.githubusercontent.com/yhirose/cpp-httplib/v0.24.0/httplib.h
  c8879fc141c2cb18379d8f68d0d257720101b5f235addf02558182248a65ad4b)
download(json.hpp https://raw.githubusercontent.com/nlohmann/json/v3.12.0/single_include/nlohmann/json.hpp
  aaf127c04cb31c406e5b04a63f1ae89369fccde6d8fa7cdda1ed4f32dfc5de63)
download(sqlite.zip https://www.sqlite.org/2025/sqlite-amalgamation-3510100.zip
  84a85d6a1b920234349f01720912c12391a4f0cb5cb998087e641dee3ef8ef2e)
file(ARCHIVE_EXTRACT INPUT "${deps}/sqlite.zip" DESTINATION "${deps}")
set(sqlite "${deps}/sqlite-amalgamation-3510100")
add_library(sqlite3 STATIC "${sqlite}/sqlite3.c")
target_include_directories(sqlite3 PUBLIC "${sqlite}")
target_compile_definitions(sqlite3 PRIVATE SQLITE_OMIT_LOAD_EXTENSION)

find_package(Threads REQUIRED)
add_library(snab_core STATIC sessions.cpp order.cpp)
target_compile_features(snab_core PUBLIC cxx_std_20)
target_include_directories(snab_core SYSTEM PUBLIC "${deps}")
target_link_libraries(snab_core PUBLIC sqlite3 Threads::Threads)
add_executable(snab main.cpp)
target_link_libraries(snab PRIVATE snab_core)
if(MSVC)
  target_compile_options(snab_core PUBLIC /utf-8 /permissive- /bigobj /W4)
  target_compile_definitions(snab PRIVATE _WIN32_WINNT=0x0A00 NOMINMAX WIN32_LEAN_AND_MEAN)
  target_link_libraries(snab PRIVATE ws2_32)
else()
  target_compile_options(snab_core PUBLIC -Wall -Wextra -Wpedantic)
endif()
set_target_properties(snab PROPERTIES RUNTIME_OUTPUT_DIRECTORY "$<1:${CMAKE_BINARY_DIR}/bin>")

include(CTest)
if(BUILD_TESTING)
  add_executable(snab_tests tests.cpp)
  target_link_libraries(snab_tests PRIVATE snab_core)
  foreach(test IN ITEMS totals pending invalid transition stale)
    add_test(NAME ${test} COMMAND snab_tests ${test}
      WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/..")
  endforeach()
endif()
