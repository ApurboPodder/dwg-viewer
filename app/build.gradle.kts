plugins {
    id("com.android.application")
}

android {
    namespace = "com.planroom.viewer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.planroom.viewer"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
