#!/bin/bash
# Starts the phone called "phone" and waits until it can be used. Also called again when it has broken down.
export ANDROID_USER_HOME="$HOME/.android" ANDROID_AVD_HOME="$HOME/.android/avd" ADB="$ANDROID_HOME/platform-tools/adb"
"$ADB" kill-server > /dev/null 2>&1; "$ADB" start-server > /dev/null 2>&1
nohup "$ANDROID_HOME/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -feature -Vulkan -feature -HardwareDecoder -memory 5120 -cores 3 >> "$RUNNER_TEMP/emulator.log" 2>&1 < /dev/null &
timeout 300 "$ADB" wait-for-device
timeout 420 bash -c 'until [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 3; done' || { tail -40 "$RUNNER_TEMP/emulator.log"; exit 1; }
"$ADB" shell settings put global hide_error_dialogs 1
"$ADB" shell getprop ro.build.version.release; "$ADB" shell wm size; "$ADB" shell wm density; "$ADB" shell dumpsys package com.android.chrome | grep versionName | head -2
