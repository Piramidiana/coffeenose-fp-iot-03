const credentialSecret = process.env.NODE_RED_CREDENTIAL_SECRET;

if (!credentialSecret || credentialSecret.startsWith("CHANGE_ME")) {
    throw new Error("Set a unique NODE_RED_CREDENTIAL_SECRET in infrastructure/.env");
}

module.exports = {
    credentialSecret,
    functionGlobalContext: {
        coffeeNoseTelemetry: require("/data/telemetry-gate.js")
    },
    contextStorage: {
        default: {
            module: "localfilesystem"
        }
    }
};
