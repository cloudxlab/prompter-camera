import java.util.Properties

plugins {
    id("com.android.application")
}

// The app bundles the same files that the website serves, so there is one copy of the page.
val webFiles = listOf("index.html", "vosk.js", "model.bin", "manifest.json", "icon-192.png", "icon-512.png")
abstract class CopyWeb : DefaultTask() {
    @get:InputFiles abstract val from: ConfigurableFileCollection
    @get:OutputDirectory abstract val out: DirectoryProperty
    @TaskAction fun run() {
        val dir = out.get().asFile.resolve("web")
        dir.deleteRecursively(); dir.mkdirs()
        from.files.forEach { it.copyTo(dir.resolve(if (it.parentFile.name == "fonts") "fonts/${it.name}" else it.name)) }
    }
}
val copyWeb = tasks.register<CopyWeb>("copyWeb") {
    from.from(webFiles.map { rootProject.file("../$it") }, rootProject.fileTree("../fonts"))
    out.set(layout.buildDirectory.dir("web-assets"))
}
androidComponents { onVariants { it.sources.assets?.addGeneratedSourceDirectory(copyWeb, CopyWeb::out) } }

// Release signing comes from android/keystore.properties and android/prompter-upload.jks. Neither is ever committed.
val keys = Properties().apply { rootProject.file("keystore.properties").let { f -> if (f.exists()) f.inputStream().use { load(it) } } }

android {
    namespace = "com.promptercamera.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.promptercamera.app"
        minSdk = 29
        targetSdk = 36
        versionCode = 2
        versionName = "1.0"
    }
    androidResources { noCompress += "bin" }
    signingConfigs {
        if (keys.isNotEmpty()) create("release") {
            storeFile = file(keys.getProperty("storeFile"))
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("keyPassword")
        }
    }
    buildTypes {
        release { signingConfig = signingConfigs.findByName("release") }
        debug { applicationIdSuffix = ".dev"; versionNameSuffix = "-dev" }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.core:core:1.16.0")
    implementation("androidx.webkit:webkit:1.14.0")
}
