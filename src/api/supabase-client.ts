import { createClient, SupabaseClient as SupabaseJSClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  key: string;
}

export class SupabaseClient {
  private client: SupabaseJSClient;

  constructor(config: SupabaseConfig) {
    this.client = createClient(config.url, config.key);
  }

  async fetchData(tableName: string, options: { 
    select?: string, 
    filter?: Record<string, any>, 
    limit?: number,
    order?: string,
    ascending?: boolean
  } = {}) {
    let query = this.client.from(tableName).select(options.select || '*');

    if (options.filter) {
      Object.entries(options.filter).forEach(([key, value]) => {
        query = query.eq(key, value);
      });
    }

    if (options.order) {
      query = query.order(options.order, { ascending: options.ascending ?? false });
    }

    if (options.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;

    if (error) {
      console.error(`Error fetching data from ${tableName}:`, error);
      throw error;
    }

    return data;
  }
}
