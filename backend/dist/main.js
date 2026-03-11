"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const core_1 = require("@nestjs/core");
const node_os_1 = __importDefault(require("node:os"));
const app_module_1 = require("./app.module");
function getAllowedOrigins() {
    const hosts = new Set(['localhost', '127.0.0.1']);
    for (const addresses of Object.values(node_os_1.default.networkInterfaces())) {
        for (const address of addresses ?? []) {
            if (address.internal || address.family !== 'IPv4') {
                continue;
            }
            hosts.add(address.address);
        }
    }
    return [...hosts].flatMap((host) => [`http://${host}:3000`, `http://${host}:8081`, `http://${host}:19006`]);
}
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    const port = Number(process.env.PORT ?? 3001);
    app.enableCors({
        origin: getAllowedOrigins(),
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    });
    await app.listen(port);
    console.log(`PrestigeBottles backend running on http://localhost:${port}`);
}
bootstrap();
//# sourceMappingURL=main.js.map