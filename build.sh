#!/bin/bash
set -e
SDK=/downloads/build/sdk
BT=$SDK/build-tools/34.0.0
JAR=$SDK/platforms/android-34/android.jar
JDK=/downloads/build/jdk-17.0.21.1+2
export JAVA_HOME=$JDK
export PATH=$JDK/bin:$PATH
APP=/downloads/wadi-app
OUT=$APP/build
rm -rf $OUT; mkdir -p $OUT/compiled $OUT/classes $OUT/dex

echo "== aapt2 compile"
$BT/aapt2 compile --dir $APP/app/src/main/res -o $OUT/compiled/res.zip

echo "== aapt2 link"
$BT/aapt2 link -o $OUT/base.apk \
  -I $JAR \
  --manifest $APP/AndroidManifest.xml \
  -R $OUT/compiled/res.zip \
  -A $APP/app/src/main/assets \
  --java $OUT/gen \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0 \
  --auto-add-overlay

echo "== javac"
mkdir -p $OUT/gen
if ! javac -encoding UTF-8 -source 8 -target 8 -bootclasspath $JAR -classpath $JAR \
  -d $OUT/classes \
  $(find $APP/app/src/main/java -name '*.java') \
  $(find $OUT/gen -name '*.java') > $OUT/javac.log 2>&1; then
  echo "javac FAILED"; cat $OUT/javac.log; exit 1
fi
grep -c warning $OUT/javac.log || true

echo "== d8"
$BT/d8 --lib $JAR --release --min-api 26 --output $OUT/dex $(find $OUT/classes -name '*.class')

echo "== package"
cp $OUT/base.apk $OUT/unsigned.apk
(cd $OUT/dex && zip -q $OUT/unsigned.apk classes.dex)

echo "== align"
$BT/zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk

echo "== sign"
KS=$APP/keystore/wadi-release.jks
PASS=$(cat $APP/keystore/password.txt)
$BT/apksigner sign --ks $KS --ks-pass pass:$PASS --key-pass pass:$PASS \
  --ks-key-alias wadi --out $APP/Wadi-1.0.apk $OUT/aligned.apk

echo "== verify"
$BT/apksigner verify --print-certs $APP/Wadi-1.0.apk | head -4
ls -lh $APP/Wadi-1.0.apk
