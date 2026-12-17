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

android {
    namespace = "com.promptercamera.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.promptercamera.app"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
    }
    androidResources { noCompress += "bin" }
    buildTypes {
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
