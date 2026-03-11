export declare class HealthService {
    private readonly ollamaUrl;
    private readonly ollamaModel;
    checkOllama(): Promise<{
        healthy: boolean;
        message: string;
        model?: string;
    }>;
    getStatus(): Promise<{
        status: string;
        timestamp: string;
        ollama: {
            healthy: boolean;
            message: string;
            model?: string;
        };
    }>;
}
