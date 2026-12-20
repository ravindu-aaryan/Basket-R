plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.skyhoops.game"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.skyhoops.game"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    // The game ships large pre-compressed MediaPipe model files; keep them byte-identical.
    androidResources {
        noCompress += listOf("wasm", "data", "tflite", "binarypb", "woff2")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
