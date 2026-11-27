# Sample proguard-rules.pro for offline R8/ProGuard audit
-dontobfuscate
-dontshrink
-dontoptimize
-ignorewarnings
-dontwarn **
-keep class com.** { *; }
-keepattributes SourceFile,LineNumberTable
