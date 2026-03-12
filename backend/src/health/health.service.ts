import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class HealthService {
  private readonly ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  private readonly ollamaModel =
    process.env.OLLAMA_SCAN_MODEL || process.env.OLLAMA_MODEL || 'kimi-k2.5:cloud';

  async checkOllama(): Promise<{ healthy: boolean; message: string; model?: string }> {
    try {
      const response = await axios.get(`${this.ollamaUrl}/api/tags`, { timeout: 5000 });
      const models = response.data.models || [];
      const configuredModel = models.find((model: { name?: string }) => model.name === this.ollamaModel);

      return {
        healthy: true,
        message: configuredModel
          ? `Ollama is running with ${models.length} model(s). Scan model ${this.ollamaModel} is available.`
          : `Ollama is running with ${models.length} model(s). Scan model ${this.ollamaModel} is not installed locally.`,
        model: this.ollamaModel,
      };
    } catch (_error) {
      return {
        healthy: false,
        message: `Ollama is not responding. Make sure Ollama server is running on ${this.ollamaUrl}. Configured scan model: ${this.ollamaModel}. Run: ollama serve`,
        model: this.ollamaModel,
      };
    }
  }

  async getStatus() {
    const ollamaStatus = await this.checkOllama();
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      ollama: ollamaStatus,
    };
  }
}
