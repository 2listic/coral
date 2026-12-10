include(FetchContent)

find_package(imgui_node_editor REQUIRED MODULE)

find_package(glfw3 QUIET)
if(NOT glfw3_FOUND AND NOT TARGET glfw AND NOT TARGET glfw3)
  set(GLFW_BUILD_DOCS OFF CACHE BOOL "" FORCE)
  set(GLFW_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
  set(GLFW_BUILD_TESTS OFF CACHE BOOL "" FORCE)
  FetchContent_Declare(
    glfw
    GIT_REPOSITORY https://github.com/glfw/glfw.git
    GIT_TAG 3.3.8
  )
  FetchContent_MakeAvailable(glfw)
endif()

find_package(OpenGL REQUIRED)

if(TARGET glfw)
  set(_glfw_target glfw)
elseif(TARGET glfw3)
  set(_glfw_target glfw3)
else()
  set(_glfw_target glfw)
endif()

if(TARGET ${_glfw_target})
  if(MSVC)
    target_compile_options(${_glfw_target} PRIVATE /W0)
  else()
    target_compile_options(${_glfw_target} PRIVATE -w)
  endif()
endif()

add_executable(coral_node_editor
  source/node_editor_main.cc
  ${_imgui_impl_root}/imgui_impl_glfw.cpp
  ${_imgui_impl_root}/imgui_impl_opengl3.cpp)

target_compile_features(coral_node_editor PRIVATE cxx_std_20)

target_include_directories(coral_node_editor SYSTEM PRIVATE
  ${CMAKE_CURRENT_LIST_DIR}/include
  ${CMAKE_CURRENT_LIST_DIR}/../../core/include
  ${_imgui_impl_root})

target_link_libraries(coral_node_editor PRIVATE
  imgui_node_editor
  imgui
  ${_glfw_target})

if(MSVC)
  target_compile_options(coral_node_editor PRIVATE /W0)
else()
  target_compile_options(coral_node_editor PRIVATE -w)
endif()

if(TARGET OpenGL::GL)
  target_link_libraries(coral_node_editor PRIVATE OpenGL::GL)
else()
  target_link_libraries(coral_node_editor PRIVATE ${OPENGL_gl_LIBRARY})
endif()

if(APPLE)
  target_compile_definitions(coral_node_editor PRIVATE GL_SILENCE_DEPRECATION=1)
  target_link_libraries(coral_node_editor PRIVATE
    "-framework CoreFoundation"
    "-framework Cocoa"
    "-framework IOKit"
    "-framework CoreVideo")
endif()
