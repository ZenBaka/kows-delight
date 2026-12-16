plugins {
    java
}

allprojects {
    apply(plugin = "java")
    version = rootProject.property("version") as String

    repositories {
        mavenCentral()
        maven("https://repo.papermc.io/repository/maven-public/")
        maven("https://repo.opencollab.dev/main/")
    }

    java {
        toolchain.languageVersion = JavaLanguageVersion.of(21)
    }

    tasks.withType<JavaCompile> {
        options.encoding = "UTF-8"
    }

    tasks.withType<AbstractArchiveTask> {
        isPreserveFileTimestamps = false
        isReproducibleFileOrder = true
    }
}

dependencies {
    // the oldest version of Paper it runs on
    compileOnly("io.papermc.paper:paper-api:1.21.11-R0.1-SNAPSHOT")
    compileOnly("org.geysermc.floodgate:api:2.2.5-SNAPSHOT")
}

tasks.processResources {
    val version = project.version
    inputs.property("version", version)
    filesMatching("plugin.yml") { expand("version" to version) }
    // the Bedrock add-on goes inside the plugin, which hands it to Geyser
    from(project(":geyser-extension").tasks.named("jar")) {
        into("release/geyser")
        rename { "KowsDelightBedrock.jar" }
    }
    from("LICENSE", "LICENSE-FarmersDelight.txt")
}

tasks.jar {
    archiveBaseName = "KowsDelight"
    // Paper's own names already, so it has nothing to work out when the plugin loads
    manifest.attributes("paperweight-mappings-namespace" to "mojang")
}

// the Java resource pack as it's attached to a release, where the plugin sends players for it
val javaPack by tasks.registering(Copy::class) {
    from("src/main/resources/release/kowsdelight-java.zip")
    into(layout.buildDirectory.dir("libs"))
    rename { "KowsDelight-Java-$version.zip" }
}

tasks.assemble { dependsOn(javaPack) }
