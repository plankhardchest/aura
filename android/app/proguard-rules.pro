# AURA ProGuard / R8 Rules for Google Play Release Bundles (.aab)

# Preserve JavaScript <-> Android Native hardware bridge methods
-keepattributes JavascriptInterface
-keepattributes *Annotation*

-keepclassmembers class com.aura.soundscape.MainActivity$AuraNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.aura.soundscape.MainActivity$AuraNativeBridge {
    public *;
}
