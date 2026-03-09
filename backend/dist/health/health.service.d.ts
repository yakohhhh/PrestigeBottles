export declare class HealthService {
    private ollamaUrl;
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
