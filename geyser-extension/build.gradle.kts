dependencies {
    compileOnly("org.geysermc.geyser:api:2.12.2-SNAPSHOT")
}

tasks.processResources {
    val version = project.version
    inputs.property("version", version)
    filesMatching("extension.yml") { expand("version" to version) }
}
