import { HealthService } from './health.service';
export declare class HealthController {
    private readonly healthService;
    constructor(healthService: HealthService);
    getHealth(): Promise<{
        status: string;
        timestamp: string;
        ollama: {
            healthy: boolean;
            message: string;
            model?: string;
        };
    }>;
    checkOllama(): Promise<{
        healthy: boolean;
        message: string;
        model?: string;
    }>;
}
