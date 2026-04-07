import axios from 'axios';
import { sha256 } from 'js-sha256';

// const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)";
const API_BASE = import.meta.env.DEV ? "/arc-api" : "https://api.usgbc.org/arc/data";

const AUTH_HOSTNAME = API_BASE;
const DATA_HOSTNAME = API_BASE;

const SALT_URL = `${AUTH_HOSTNAME}/auth/oauth2/salt/`;
const TOKEN_URL = `${AUTH_HOSTNAME}/auth/oauth2/token/`;
const ASSETS_LIST_URL = `${DATA_HOSTNAME}/assets/`;

export interface ArcCredentials {
  subscriptionKey: string;
  clientId: string;
  clientSecret: string;
}

export interface ArcToken {
  accessToken: string;
  expiryTime: Date;
}

export class ArcClient {
  private credentials: ArcCredentials;
  private token: ArcToken | null = null;

  constructor(credentials: ArcCredentials) {
    this.credentials = credentials;
  }

  private async getSalt(): Promise<string | null> {
    const headers = {
      'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey,
      'Accept': 'application/json'
    };
    try {
      const response = await axios.get(SALT_URL, { headers, timeout: 10000 });
      console.log("Salt Response:", response.data);
      return response.data.state;
    } catch (error: any) {
      console.error("Failed to get Salt:", error.response?.data || error.message);
      return null;
    }
  }

  async authenticate(): Promise<boolean> {
    const state = await this.getSalt();
    if (!state) return false;

    const concatenated = (this.credentials.clientId + this.credentials.clientSecret + state).trim();
    const hashedSecret = sha256(concatenated);

    const payload = {
      grant_type: "client_credentials",
      state: state,
      client_id: this.credentials.clientId,
      client_secret: hashedSecret
    };

    const headers = {
      'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey,
      'Content-Type': 'application/json'
    };

    try {
      const response = await axios.post(TOKEN_URL, payload, { headers, timeout: 10000 });
      const data = response.data;
      console.log("Auth Response Success:", data.access_token ? "Token received" : "No token");
      
      const expiresIn = data.expires_in || 3600;
      const expiryTime = new Date();
      expiryTime.setSeconds(expiryTime.getSeconds() + parseInt(expiresIn));

      this.token = {
        accessToken: data.access_token,
        expiryTime: expiryTime
      };
      return true;
    } catch (error: any) {
      console.error("Authentication Failed Details:", error.response?.data || error.message);
      return false;
    }
  }

  private async makeApiCall(method: 'GET' | 'POST', url: string, jsonData?: any) {
    if (!this.token || new Date() > this.token.expiryTime) {
      const authSuccess = await this.authenticate();
      if (!authSuccess) throw new Error("Authentication failed");
    }

    const headers = {
      'Authorization': `Bearer ${this.token?.accessToken}`,
      'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey,
      'Content-Type': 'application/json'
    };

    try {
      const response = await axios({
        method,
        url,
        headers,
        data: jsonData,
        timeout: 30000
      });
      return response.data;
    } catch (error: any) {
      console.error(`API Error (${error.response?.status}):`, error.response?.data || error.message);
      throw error;
    }
  }

  async listProjects(pageSize: number = 1000): Promise<any[]> {
    const url = `${ASSETS_LIST_URL}?page_size=${pageSize}`;
    const data = await this.makeApiCall('GET', url);
    return data.results || data;
  }

  async searchAssets(query: string): Promise<any> {
    const url = `${DATA_HOSTNAME}/assets/search/?q=${query}`;
    return await this.makeApiCall('GET', url);
  }

  async listMeters(projectId: string, pageSize: number = 1000): Promise<any[]> {
    const url = `${DATA_HOSTNAME}/assets/LEED:${projectId}/meters/?page_size=${pageSize}`;
    const data = await this.makeApiCall('GET', url);
    return data.results || data;
  }

  async createMeter(projectId: string, name: string, typeId: number, unit: string): Promise<any> {
    const url = `${DATA_HOSTNAME}/assets/LEED:${projectId}/meters/`;
    const partnerMeterId = Math.floor(Math.random() * 90000000) + 10000000;
    const payload = {
      name: name,
      type: typeId,
      native_unit: unit,
      partner_details: 3,
      partner_meter_id: partnerMeterId
    };
    return await this.makeApiCall('POST', url, payload);
  }

  async bulkUploadConsumption(projectId: string, meterId: string, payload: any[]): Promise<any> {
    const url = `${DATA_HOSTNAME}/assets/LEED:${projectId}/meters/ID:${meterId}/bulkconsumption/`;
    return await this.makeApiCall('POST', url, payload);
  }

  async fetchConsumptionHistory(projectId: string, meterId: string, pageSize: number = 1000): Promise<any[]> {
    const url = `${DATA_HOSTNAME}/assets/LEED:${projectId}/meters/ID:${meterId}/consumption/?page_size=${pageSize}`;
    const data = await this.makeApiCall('GET', url);
    return data.results || data;
  }

  async submitIaqMeasurement(projectId: string, meterId: string, date: string, readings: { r1: number, r2: number, r3: number }): Promise<any> {
    const url = `${DATA_HOSTNAME}/assets/LEED:${projectId}/meters/ID:${meterId}/measurements/`;
    const payload = {
      "start_date": `${date}T00:00:00Z`,
      "end_date": `${date}T23:59:59Z`,
      "reading1": readings.r1,
      "reading2": readings.r2,
      "reading3": readings.r3
    };
    return await this.makeApiCall('POST', url, payload);
  }
}
