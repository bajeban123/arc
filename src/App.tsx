import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Activity, 
  Database, 
  FileUp, 
  Settings, 
  Plus, 
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Table as TableIcon
} from 'lucide-react';
import { ArcClient } from './api/arc-client';
import type { ArcCredentials } from './api/arc-client';
import { SupabaseClient } from './api/supabase-client';
import { FileParser } from './utils/file-parser';
import type { ParsedData } from './utils/file-parser';

type Tab = 'projects' | 'meters' | 'data-manager' | 'settings' | 'iaq';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('settings');
  const [credentials, setCredentials] = useState<ArcCredentials>(() => {
    const envSubKey = import.meta.env.VITE_ARC_SUBSCRIPTION_KEY;
    const envClientId = import.meta.env.VITE_ARC_CLIENT_ID;
    const envClientSecret = import.meta.env.VITE_ARC_CLIENT_SECRET;
    
    // If environment variables are set, they MUST win
    if (envSubKey && envClientId && envClientSecret) {
      return {
        subscriptionKey: envSubKey,
        clientId: envClientId,
        clientSecret: envClientSecret
      };
    }

    return {
      subscriptionKey: localStorage.getItem('arc_sub_key') || '',
      clientId: localStorage.getItem('arc_client_id') || '',
      clientSecret: localStorage.getItem('arc_client_secret') || ''
    };
  });

  const [supabaseConfig, setSupabaseConfig] = useState(() => {
    const envUrl = import.meta.env.VITE_SUPABASE_URL;
    const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    
    if (envUrl && envKey) {
      return { url: envUrl, key: envKey };
    }

    return {
      url: localStorage.getItem('sb_url') || '',
      key: localStorage.getItem('sb_key') || ''
    };
  });

  const [arcClient, setArcClient] = useState<ArcClient | null>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [meters, setMeters] = useState<any[]>([]);
  const [selectedMeterId, setSelectedMeterId] = useState<string>('');
  
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);

  // Data Loading State
  const [dataSource, setDataSource] = useState<'file' | 'supabase'>('file');
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [mapping, setMapping] = useState({ dateCol: '', valCol: '', endDateCol: '' });
  const [supabaseTableName, setSupabaseTableName] = useState('');

  // IAQ State
  const [iaqData, setIaqData] = useState({ r1: 10, r2: 10, r3: 80, date: new Date().toISOString().split('T')[0] });

  const isConfigured = useMemo(() => 
    credentials.subscriptionKey && credentials.clientId && credentials.clientSecret,
  [credentials]);

  useEffect(() => {
    if (isConfigured) {
      const client = new ArcClient(credentials);
      setArcClient(client);
      
      // Auto-fetch projects if credentials are provided
      const autoFetch = async () => {
        setLoading(true);
        try {
          // Explicitly authenticate first
          const success = await client.authenticate();
          if (success) {
            const data = await client.listProjects();
            setProjects(data);
            setStatus({ type: 'success', message: 'Credentials autofilled and authenticated!' });
            setActiveTab('projects');
          } else {
            setStatus({ type: 'error', message: 'Autofill authentication failed. Check console for details.' });
          }
        } catch (e: any) {
          console.error("Auto-fetch failed:", e);
          setStatus({ type: 'error', message: `Initialization error: ${e.message}` });
        } finally {
          setLoading(false);
        }
      };
      autoFetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured, credentials.subscriptionKey, credentials.clientId, credentials.clientSecret]);

  const saveSettings = () => {
    localStorage.setItem('arc_sub_key', credentials.subscriptionKey);
    localStorage.setItem('arc_client_id', credentials.clientId);
    localStorage.setItem('arc_client_secret', credentials.clientSecret);
    localStorage.setItem('sb_url', supabaseConfig.url);
    localStorage.setItem('sb_key', supabaseConfig.key);
    setStatus({ type: 'success', message: 'Settings saved locally!' });
  };

  const fetchProjects = async () => {
    if (!arcClient) return;
    setLoading(true);
    try {
      const data = await arcClient.listProjects();
      setProjects(data);
      setStatus({ type: 'success', message: `Fetched ${data.length} projects.` });
      setActiveTab('projects');
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to fetch projects. Check credentials.' });
    } finally {
      setLoading(false);
    }
  };

  const fetchMeters = async (pid: string) => {
    if (!arcClient) return;
    setSelectedProjectId(pid);
    setLoading(true);
    try {
      const data = await arcClient.listMeters(pid);
      setMeters(data);
      setActiveTab('meters');
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to fetch meters.' });
    } finally {
      setLoading(false);
    }
  };

  const fetchFromSupabase = async () => {
    if (!supabaseConfig.url || !supabaseConfig.key || !supabaseTableName) {
      setStatus({ type: 'error', message: 'Please provide Supabase config and table name.' });
      return;
    }
    setLoading(true);
    try {
      const sb = new SupabaseClient(supabaseConfig);
      const data = await sb.fetchData(supabaseTableName, { limit: 1000 });
      setParsedData({ 
        headers: data && data.length > 0 ? Object.keys(data[0]) : [],
        rows: data || []
      });
      setDataSource('supabase');
      setStatus({ type: 'success', message: `Fetched ${data?.length} rows from Supabase.` });
    } catch (e: any) {
      setStatus({ type: 'error', message: `Supabase Error: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await FileParser.parseFile(file);
      setParsedData(data);
      setDataSource('file');
      setStatus({ type: 'success', message: 'File parsed successfully!' });
    } catch (e: any) {
      setStatus({ type: 'error', message: e.message });
    }
  };

  const pushToArc = async () => {
    if (!arcClient || !selectedProjectId || !selectedMeterId || !parsedData) return;
    if (!mapping.dateCol || !mapping.valCol) {
      setStatus({ type: 'error', message: 'Please map Date and Value columns.' });
      return;
    }

    setLoading(true);
    try {
      const payload = parsedData.rows.map(row => {
        const startTs = new Date(row[mapping.dateCol]);
        const endTs = mapping.endDateCol ? new Date(row[mapping.endDateCol]) : new Date(startTs.getTime() + 15 * 60000);
        
        return {
          start_date: startTs.toISOString().split('.')[0],
          end_date: endTs.toISOString().split('.')[0],
          reading: parseFloat(row[mapping.valCol])
        };
      }).filter(item => !isNaN(item.reading));

      await arcClient.bulkUploadConsumption(selectedProjectId, selectedMeterId, payload);
      setStatus({ type: 'success', message: 'Data uploaded successfully to Arc!' });
    } catch (e: any) {
      setStatus({ type: 'error', message: `Upload failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const submitIaq = async () => {
    if (!arcClient || !selectedProjectId || !selectedMeterId) return;
    setLoading(true);
    try {
      await arcClient.submitIaqMeasurement(selectedProjectId, selectedMeterId, iaqData.date, {
        r1: iaqData.r1, r2: iaqData.r2, r3: iaqData.r3
      });
      setStatus({ type: 'success', message: 'IAQ Measurement submitted!' });
    } catch (e: any) {
      setStatus({ type: 'error', message: `Submission failed: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const renderStatus = () => {
    if (!status) return null;
    return (
      <div className={`card animate-fade-in`} style={{ 
        borderLeft: `4px solid var(--${status.type})`,
        background: 'rgba(15, 23, 42, 0.9)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {status.type === 'success' ? <CheckCircle2 color="var(--success)" /> : <AlertCircle color="var(--accent)" />}
          <span>{status.message}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="logo">ARC UPLOADER</div>
        
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <button 
            className={`tab ${activeTab === 'projects' ? 'active' : ''}`}
            onClick={() => setActiveTab('projects')}
          >
            <Building2 size={18} /> Projects
          </button>
          <button 
            className={`tab ${activeTab === 'meters' ? 'active' : ''}`}
            onClick={() => setActiveTab('meters')}
          >
            <Activity size={18} /> Meters
          </button>
          <button 
            className={`tab ${activeTab === 'data-manager' ? 'active' : ''}`}
            onClick={() => setActiveTab('data-manager')}
          >
            <TableIcon size={18} /> Data Manager
          </button>
          <button 
            className={`tab ${activeTab === 'iaq' ? 'active' : ''}`}
            onClick={() => setActiveTab('iaq')}
          >
            <Plus size={18} /> IAQ Measure
          </button>
          <button 
            className={`tab ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={18} /> Settings
          </button>
        </nav>

        <div style={{ marginTop: 'auto' }}>
          <div className="card" style={{ padding: '1rem', fontSize: '0.8rem' }}>
            <div style={{ color: 'var(--text-muted)' }}>ACTIVE PROJECT</div>
            <div style={{ fontWeight: 600 }}>{selectedProjectId || 'None'}</div>
            <div style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>ACTIVE METER</div>
            <div style={{ fontWeight: 600 }}>{selectedMeterId || 'None'}</div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        {renderStatus()}

        {activeTab === 'settings' && (
          <div className="animate-fade-in">
            <h1>Settings & Credentials</h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>Configure your API connections below.</p>
            
            <div className="card">
              <h3 style={{ marginBottom: '1rem' }}><Activity size={18} /> Arc API Credentials</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label>Subscription Key</label>
                  <input 
                    type="password" 
                    value={credentials.subscriptionKey}
                    onChange={e => setCredentials({...credentials, subscriptionKey: e.target.value})}
                  />
                </div>
                <div>
                  <label>Client ID</label>
                  <input 
                    type="password" 
                    value={credentials.clientId}
                    onChange={e => setCredentials({...credentials, clientId: e.target.value})}
                  />
                </div>
              </div>
              <div style={{ marginTop: '1rem' }}>
                <label>Client Secret</label>
                <input 
                  type="password" 
                  value={credentials.clientSecret}
                  onChange={e => setCredentials({...credentials, clientSecret: e.target.value})}
                />
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: '1rem' }}><Database size={18} /> Supabase Configuration</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label>Project URL</label>
                  <input 
                    placeholder="https://xyz.supabase.co"
                    value={supabaseConfig.url}
                    onChange={e => setSupabaseConfig({...supabaseConfig, url: e.target.value})}
                  />
                </div>
                <div>
                  <label>Anon/Service Key</label>
                  <input 
                    type="password"
                    value={supabaseConfig.key}
                    onChange={e => setSupabaseConfig({...supabaseConfig, key: e.target.value})}
                  />
                </div>
              </div>
            </div>

            <button className="primary" onClick={saveSettings}>Save Configuration</button>
            <button 
               style={{ marginLeft: '1rem', background: 'var(--glass)', color: 'white' }}
               onClick={fetchProjects}
               disabled={!isConfigured || loading}
            >
              {loading ? <Loader2 className="spinner" size={18} /> : 'Test Connection & Fetch Projects'}
            </button>
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="animate-fade-in">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h1>Building Projects</h1>
              <div className="card" style={{ padding: '0.5rem 1rem', margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                 Total Accessible: <span style={{ fontWeight: 600, color: 'white' }}>{projects.length}</span>
              </div>
            </div>
            <div className="data-table-container" style={{ marginTop: '2rem' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>LEED ID</th>
                    <th>Type</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p: any) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.leed_id}</td>
                      <td>{p.project_type}</td>
                      <td>
                        <button onClick={() => fetchMeters(p.leed_id)}>
                          View Meters <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'meters' && (
          <div className="animate-fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h1>Meters Management</h1>
              <div className="card" style={{ padding: '0.5rem 1rem', margin: 0 }}>
                 PID: {selectedProjectId}
              </div>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem', marginTop: '2rem' }}>
              <div className="data-table-container">
                <h3>Select Meter</h3>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>ID</th>
                      <th>Unit</th>
                      <th>Type</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meters.map((m: any) => (
                      <tr key={m.id} className={selectedMeterId === m.id ? 'selected' : ''}>
                        <td>{m.name}</td>
                        <td>{m.id}</td>
                        <td>{m.native_unit}</td>
                        <td>{m.type}</td>
                        <td>
                          <button onClick={() => {
                            setSelectedMeterId(m.id);
                            setStatus({ type: 'info', message: `Meter '${m.name}' selected.` });
                            setActiveTab('data-manager');
                          }}>
                            Select
                          </button>
                        </td>
                      </tr>
                    ))}
                    {meters.length === 0 && (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No meters found. Fetch or create one.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <h3>Create New Meter</h3>
                <div style={{ marginTop: '1rem' }}>
                  <label>Name</label>
                  <input id="new-meter-name" placeholder="e.g. Office CO2 Sensor" />
                </div>
                <div style={{ marginTop: '1rem' }}>
                  <label>Type (206=CO2, 205=VOC)</label>
                  <input id="new-meter-type" defaultValue="206" />
                </div>
                <div style={{ marginTop: '1rem' }}>
                  <label>Unit (ppm, ug/m3)</label>
                  <input id="new-meter-unit" defaultValue="ppm" />
                </div>
                <button 
                  className="primary" 
                  style={{ marginTop: '1.5rem', width: '100%' }}
                  onClick={async () => {
                    const name = (document.getElementById('new-meter-name') as HTMLInputElement).value;
                    const type = parseInt((document.getElementById('new-meter-type') as HTMLInputElement).value);
                    const unit = (document.getElementById('new-meter-unit') as HTMLInputElement).value;
                    if (!arcClient || !selectedProjectId || !name) {
                      setStatus({ type: 'error', message: 'Name and Project ID are required.' });
                      return;
                    }
                    setLoading(true);
                    try {
                      const res = await arcClient.createMeter(selectedProjectId, name, type, unit);
                      setStatus({ type: 'success', message: `Created meter: ${res.id}` });
                      fetchMeters(selectedProjectId);
                    } catch (e: any) {
                      setStatus({ type: 'error', message: `Failed to create: ${e.message}` });
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading || !selectedProjectId}
                >
                  Create Meter
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'iaq' && (
          <div className="animate-fade-in">
            <h1>IAQ Measurements</h1>
            <div className="card">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                <div>
                  <label>Warning %</label>
                  <input type="number" value={iaqData.r1} onChange={e => setIaqData({...iaqData, r1: parseInt(e.target.value)})}/>
                </div>
                <div>
                  <label>Fail %</label>
                  <input type="number" value={iaqData.r2} onChange={e => setIaqData({...iaqData, r2: parseInt(e.target.value)})}/>
                </div>
                <div>
                  <label>Success %</label>
                  <input type="number" value={iaqData.r3} onChange={e => setIaqData({...iaqData, r3: parseInt(e.target.value)})}/>
                </div>
              </div>
              <div style={{ marginTop: '1rem' }}>
                  <label>Date</label>
                  <input type="date" value={iaqData.date} onChange={e => setIaqData({...iaqData, date: e.target.value})}/>
              </div>
              <button className="primary" style={{ marginTop: '2rem', width: '100%' }} onClick={submitIaq} disabled={loading || !selectedMeterId}>
                Submit IAQ Data
              </button>
            </div>
          </div>
        )}

        {activeTab === 'data-manager' && (
          <div className="animate-fade-in">
            <h1>Data Manager</h1>
            {!selectedMeterId && (
              <div className="card" style={{ background: 'rgba(244, 63, 94, 0.1)', borderColor: 'var(--accent)' }}>
                 Please select a meter first.
              </div>
            )}

            <div className="card" style={{ opacity: selectedMeterId ? 1 : 0.5, pointerEvents: selectedMeterId ? 'auto' : 'none' }}>
              <div style={{ display: 'flex', gap: '2rem' }}>
                <div style={{ flex: 1 }}>
                  <h3>1. Choose Data Source</h3>
                  <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                    <button 
                      onClick={() => setDataSource('file')}
                      className={dataSource === 'file' ? 'primary' : ''}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                      <FileUp size={18} /> Local File
                    </button>
                    <button 
                      onClick={() => setDataSource('supabase')}
                      className={dataSource === 'supabase' ? 'primary' : ''}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                      <Database size={18} /> Supabase
                    </button>
                  </div>

                  {dataSource === 'file' && (
                    <div style={{ marginTop: '1.5rem' }}>
                      <input type="file" accept=".xlsx,.csv" onChange={handleFileUpload} />
                    </div>
                  )}

                  {dataSource === 'supabase' && (
                    <div style={{ marginTop: '1.5rem' }}>
                      <label>Table Name</label>
                      <input placeholder="e.g. sensor_data" value={supabaseTableName} onChange={e => setSupabaseTableName(e.target.value)}/>
                      <button 
                        style={{ marginTop: '1rem', width: '100%', background: 'var(--glass)', color: 'white' }}
                        onClick={fetchFromSupabase}
                        disabled={loading}
                      >
                        {loading ? <Loader2 className="spinner" size={16}/> : 'Fetch from Supabase'}
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ flex: 1 }}>
                  <h3>2. Column Mapping</h3>
                  <div style={{ marginTop: '1rem' }}>
                    <label>Start Date Column</label>
                    <select value={mapping.dateCol} onChange={e => setMapping({...mapping, dateCol: e.target.value})}>
                      <option value="">Select column...</option>
                      {parsedData?.headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <label>Value (Reading) Column</label>
                    <select value={mapping.valCol} onChange={e => setMapping({...mapping, valCol: e.target.value})}>
                      <option value="">Select column...</option>
                      {parsedData?.headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {parsedData && (
                <div style={{ marginTop: '2rem' }}>
                  <h3>3. Data Preview</h3>
                  <div className="data-table-container" style={{ maxHeight: '300px', marginTop: '1rem' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          {parsedData.headers.map(h => <th key={h}>{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {parsedData.rows.slice(0, 5).map((row, i) => (
                          <tr key={i}>
                            {parsedData.headers.map(h => <td key={h}>{row[h]}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button className="primary" style={{ marginTop: '2rem', width: '100%', fontSize: '1.2rem' }} onClick={pushToArc} disabled={loading}>
                    {loading ? <Loader2 className="spinner" size={20}/> : 'PUSH TO ARC API'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <style>{`
        .spinner { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        label { font-size: 0.8rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase; }
      `}</style>
    </div>
  );
};

export default App;
