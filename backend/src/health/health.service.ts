import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class HealthService {
  private ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';

  async checkOllama(): Promise<{ healthy: boolean; message: string; model?: string }> {
    try {
      const response = await axios.get(`${this.ollamaUrl}/api/tags`, { timeout: 5000 });
      const models = response.data.models || [];
      return {
        healthy: true,
        message: `Ollama is running with ${models.length} model(s)`,
        model: models.length > 0 ? models[0].name : undefined,
      };
    } catch (error) {
      return {
        healthy: false,
        message: `Ollama is not responding. Make sure Ollama server is running on ${this.ollamaUrl}. Run: ollama serve`,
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
