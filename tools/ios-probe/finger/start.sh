#!/bin/sh
# Start the finger in the simulator (Finger.swift): start.sh <simulator's id> <folder of the orders>
#
# On a Mac under load, Xcode sometimes gives up before the finger is ready: "Timed out waiting for AX loaded
# notification" (29 Dec 2026, load 241). The page then waited 15 minutes for a finger that never came. So the finger is
# started again while it has not written its file "ready" (Finger.swift), three times at most. Never after that: a second
# finger would begin with the first order again.
simulator=$1
folder=$2
for try in 1 2 3; do
  TEST_RUNNER_FINGER_FOLDER="$folder" xcodebuild test-without-building -project tools/ios-probe/finger/Finger.xcodeproj \
    -scheme Finger -destination "id=$simulator" -derivedDataPath finger-build
  [ -e "$folder/ready" ] && exit
  echo "The finger did not start (try $try of 3)."
done
exit 1
