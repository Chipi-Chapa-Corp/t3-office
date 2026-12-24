cmake_minimum_required(VERSION 3.24)
project(office_speech CXX C)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_INSTALL_RPATH "$ORIGIN")
set(BUILD_TESTING OFF)
set(CMAKE_POLICY_DEFAULT_CMP0077 NEW)
set(MODULES tts)
set(ONNXRUNTIME_ENABLED ON)
set(TFLITE_ENABLED OFF)
set(USE_VITS_BACKEND ON)
set(USE_PRE_SYNTHESIZED_BACKEND OFF)
set(ARCHIVE_SUPPORT OFF)

file(WRITE "${CMAKE_FIND_PACKAGE_REDIRECTS_DIR}/boost_mp11-config.cmake" "")
file(WRITE "${CMAKE_FIND_PACKAGE_REDIRECTS_DIR}/protobuf-config.cmake" "")
file(WRITE "${CMAKE_FIND_PACKAGE_REDIRECTS_DIR}/onnxruntime-config.cmake" "
add_library(onnxruntime::onnxruntime SHARED IMPORTED)
set_target_properties(onnxruntime::onnxruntime PROPERTIES
  IMPORTED_LOCATION \"${ONNXRUNTIME_DIR}/lib/libonnxruntime.so\"
  INTERFACE_INCLUDE_DIRECTORIES \"${ONNXRUNTIME_DIR}/include\")
")

add_subdirectory("${GIGA_EDGE_DIR}" giga_edge EXCLUDE_FROM_ALL)
find_package(jsoncpp REQUIRED)
add_executable(office-speech main.cpp)
target_include_directories(office-speech PRIVATE "${GIGA_EDGE_DIR}/giga_edge/modules/tts/internal")
target_link_libraries(office-speech PRIVATE tts_module JsonCpp::JsonCpp onnxruntime::onnxruntime)
install(TARGETS office-speech DESTINATION .)
file(REAL_PATH "${ONNXRUNTIME_DIR}/lib/libonnxruntime.so.1" onnxruntime_library)
install(FILES "${onnxruntime_library}" DESTINATION . RENAME libonnxruntime.so.1)
