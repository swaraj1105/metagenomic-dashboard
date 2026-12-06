"use client";

import { useState, useRef, useMemo } from "react";
import { AlertCircle, Download, Image as ImageIcon, FileText, ShieldCheck, Copy, Loader2, Sparkles, Search, ArrowUpDown, Filter } from "lucide-react";
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";
import { motion, AnimatePresence } from "framer-motion";
import { toPng } from "html-to-image";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "https://metagenomic-dashboard.onrender.com"
).replace(/\/$/, "");

export default function Dashboard() {
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<any[] | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Data Grid States
  const [searchTerm, setSearchTerm] = useState("");
  const [showOnlySignificant, setShowOnlySignificant] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);

  const plotRef = useRef<HTMLDivElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFile(e.target.files[0]);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setFileHash(null);
    setData(null); 
    setSearchTerm("");
    setShowOnlySignificant(false);
    setSortConfig(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_URL}/api/analyze`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || "Error analyzing file.");
      }

      const result = await response.json();
      setData(result.data);
      setFileHash(result.hash);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Memoized data processing for the grid
  const processedTableData = useMemo(() => {
    if (!data) return [];
    let result = [...data];

    if (showOnlySignificant) {
      result = result.filter(item => item.significant);
    }

    if (searchTerm) {
      result = result.filter(item => item.taxon.toLowerCase().includes(searchTerm.toLowerCase()));
    }

    if (sortConfig) {
      result.sort((a, b) => {
        const aVal = a[sortConfig.key];
        const bVal = b[sortConfig.key];
        
        if (aVal < bVal) return sortConfig.direction === "asc" ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    // Performance Fix: Only render the top 100 rows to prevent browser freezing
    return result.slice(0, 100);
  }, [data, searchTerm, showOnlySignificant, sortConfig]);

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const exportToCSV = () => {
    if (!data) return;
    const headers = ["Taxon", "Log2FC", "Mean_Env1", "Mean_Env2", "P_Value", "Padj", "Significant"];
    const csvRows = [headers.join(",")];
    
    // Exports the FULL dataset, not just the sliced 100 rows
    data.forEach(row => {
      const values = [row.taxon, row.log2fc, row.mean_env1, row.mean_env2, row.p_value, row.padj, row.significant];
      csvRows.push(values.join(","));
    });
    
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "metagenomic_statistical_results.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const exportToPNG = async () => {
    const element = plotRef.current;
    if (!element) return;
    
    try {
      const dataUrl = await toPng(element, {
        backgroundColor: "#0F172A", 
        pixelRatio: 2, 
      });
      
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "volcano_plot_high_res.png";
      a.click();
    } catch (err) {
      console.error("Failed to generate image", err);
    }
  };

  const getDotColor = (log2fc: number, significant: boolean) => {
    if (!significant) return "#64748B"; 
    if (log2fc > 1) return "#2DD4BF";   
    if (log2fc < -1) return "#F472B6";  
    return "#64748B";
  };

  const VolcanoTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 border border-slate-700 p-4 rounded-xl shadow-2xl">
          <p className="text-white font-bold mb-2 tracking-wide">{data.taxon}</p>
          <div className="space-y-1">
            <p className="text-sm text-slate-300 flex justify-between gap-4">
              <span>Log2FC:</span> 
              <span className="text-teal-400 font-mono">{data.log2fc}</span>
            </p>
            <p className="text-sm text-slate-300 flex justify-between gap-4">
              <span>P-Adj:</span> 
              <span className="text-pink-400 font-mono">{data.padj.toExponential(2)}</span>
            </p>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950 text-slate-200 font-sans pb-12 overflow-x-hidden selection:bg-teal-500/30">
      
      <div className="pt-16 pb-12 px-6 text-center relative z-10">
        <div className="inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-teal-300 text-sm font-medium mb-6">
          <Sparkles size={14} /> M.Sc. Project Architecture
        </div>
        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight mb-4">
          <span className="bg-clip-text text-transparent bg-gradient-to-r from-teal-400 via-emerald-400 to-purple-500">
            Metagenomic Taxonomy
          </span>
        </h1>
        <p className="text-slate-400 font-medium max-w-2xl mx-auto text-lg">
          Upload microbial abundance datasets to securely compute Log2FC, P-values, and False Discovery Rates with cryptographic integrity.
        </p>
      </div>

      <div className="max-w-6xl mx-auto px-6 space-y-8 relative z-10">
        
        <motion.section 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-slate-900 rounded-2xl shadow-xl p-8 border border-slate-800"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 text-slate-950 font-bold shadow-lg">1</div>
            <h2 className="text-xl font-semibold text-white">Upload Dataset</h2>
            <span className="ml-auto text-xs font-mono text-slate-500 bg-slate-950 px-2 py-1 rounded">Requires 7 CSV Columns</span>
          </div>

          <div className="relative border border-dashed border-slate-700 bg-slate-950 hover:bg-slate-950/80 hover:border-teal-500/50 transition-all duration-300 rounded-xl p-12 flex flex-col items-center justify-center text-center cursor-pointer group">
            <input type="file" accept=".csv" onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
            <div className="bg-slate-800 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform duration-300 group-hover:bg-teal-500/20">
              <Download className="text-teal-400" size={32} />
            </div>
            <p className="text-slate-200 font-medium text-lg">{file ? file.name : "Drag & drop your replicates CSV here"}</p>
            <p className="text-slate-500 text-sm mt-2">or click to browse from your computer</p>
          </div>

          <div className="mt-8 flex justify-center">
             <button 
                onClick={handleUpload} 
                disabled={loading || !file} 
                className="flex items-center gap-2 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 px-8 py-3 rounded-full font-bold transition-all hover:shadow-[0_0_20px_rgba(45,212,191,0.4)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none"
              >
                {loading ? <><Loader2 className="animate-spin" size={18} /> Processing Dataset...</> : "Run Statistical Analysis"}
              </button>
          </div>
        </motion.section>

        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-red-950/50 border border-red-900 text-red-200 p-4 rounded-xl flex items-center gap-3 overflow-hidden"
            >
              <AlertCircle size={20} className="text-red-400 min-w-[20px]"/>
              <p>{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {loading && !data && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
             <div className="h-[500px] rounded-2xl bg-slate-900 animate-pulse border border-slate-800"></div>
             <div className="h-[500px] rounded-2xl bg-slate-900 animate-pulse border border-slate-800"></div>
          </motion.div>
        )}

        {data && (
          <motion.div 
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="space-y-8 pt-4"
          >
            {/* Hash Badge */}
            {fileHash && (
              <div className="bg-emerald-950/40 border border-emerald-900 p-5 rounded-2xl flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="bg-emerald-900/50 p-2 rounded-lg">
                    <ShieldCheck className="text-emerald-400" size={24} />
                  </div>
                  <div>
                    <p className="text-emerald-300 font-semibold text-sm tracking-wide uppercase">Cryptographic Provenance Verified</p>
                    <p className="text-emerald-400/60 text-xs font-mono mt-1">{fileHash}</p>
                  </div>
                </div>
                <button 
                  onClick={() => navigator.clipboard.writeText(fileHash)}
                  className="text-emerald-400 hover:text-white p-2 hover:bg-emerald-800/50 rounded-lg transition-all"
                  title="Copy Hash"
                >
                  <Copy size={18} />
                </button>
              </div>
            )}

            <div className="flex justify-end gap-4">
              <button onClick={exportToCSV} className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-5 py-2.5 rounded-xl transition-all font-medium text-sm">
                <FileText size={16} className="text-purple-400" /> Download Processed CSV
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Plot Card */}
              <section className="bg-slate-900 rounded-2xl shadow-xl p-6 border border-slate-800">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-purple-400 to-pink-500 text-white font-bold shadow-sm">2</div>
                    <h2 className="text-xl font-semibold text-white">Volcano Plot</h2>
                  </div>
                  <button onClick={exportToPNG} className="flex items-center gap-2 text-teal-300 hover:text-white bg-teal-500/10 hover:bg-teal-500/20 border border-teal-900 px-4 py-2 rounded-lg transition-all text-sm font-medium">
                    <ImageIcon size={16} /> Export High-Res PNG
                  </button>
                </div>
                
                <div ref={plotRef} className="h-[400px] w-full p-4 bg-slate-950 rounded-xl border border-slate-800">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                      <XAxis type="number" dataKey="log2fc" name="Log2FC" stroke="#94A3B8" domain={['auto', 'auto']} tick={{ fill: '#64748B' }} />
                      <YAxis type="number" dataKey="neg_log10_padj" name="-Log10(Padj)" stroke="#94A3B8" tick={{ fill: '#64748B' }} />
                      <Tooltip content={<VolcanoTooltip />} cursor={{ strokeDasharray: '3 3', stroke: '#475569' }} />
                      <ReferenceLine x={1} stroke="#64748B" strokeDasharray="3 3" />
                      <ReferenceLine x={-1} stroke="#64748B" strokeDasharray="3 3" />
                      <ReferenceLine y={1.3} stroke="#64748B" strokeDasharray="3 3" />
                      <Scatter name="Taxa" data={data.slice(0, 500)} isAnimationActive={false}>
                         {data.slice(0, 500).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={getDotColor(entry.log2fc, entry.significant)} className="transition-opacity hover:opacity-80" />
                           ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Heatmap Card */}
              <section className="bg-slate-900 rounded-2xl shadow-xl p-6 border border-slate-800 flex flex-col">
                <div className="flex items-center gap-3 mb-8">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-pink-400 to-rose-500 text-white font-bold shadow-sm">3</div>
                  <h2 className="text-xl font-semibold text-white">Expression Heatmap</h2>
                </div>
                
                <div className="flex-1 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
                  <div className="grid grid-cols-3 gap-2 bg-slate-800 p-3 font-semibold text-xs tracking-wider uppercase text-slate-400 border-b border-slate-700">
                    <div className="pl-2">Taxonomy</div>
                    <div className="text-center">Environment A</div>
                    <div className="text-center">Environment B</div>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[350px] max-h-[400px] custom-scrollbar">
                    {/* Performance Fix: Render top 100 and swap <motion.div> for standard <div> */}
                    {data.slice(0, 100).map((row, idx) => {
                      const op1 = Math.min((row.mean_env1 / 300), 1) * 100; 
                      const op2 = Math.min((row.mean_env2 / 300), 1) * 100;
                      
                      return (
                        <div 
                          key={idx} className="grid grid-cols-3 gap-2 items-center text-sm p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                        >
                          <div className="truncate pl-1 text-slate-300 font-medium">{row.taxon}</div>
                          <div className="h-6 rounded-md shadow-inner relative overflow-hidden bg-slate-900">
                             <div className="absolute inset-0" style={{ backgroundColor: `color-mix(in srgb, #2DD4BF ${op1}%, transparent)`}}></div>
                          </div>
                          <div className="h-6 rounded-md shadow-inner relative overflow-hidden bg-slate-900">
                             <div className="absolute inset-0" style={{ backgroundColor: `color-mix(in srgb, #F472B6 ${op2}%, transparent)`}}></div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </section>

              {/* Interactive Data Grid */}
              <section className="col-span-1 lg:col-span-2 bg-slate-900 rounded-2xl shadow-xl p-6 border border-slate-800">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 text-white font-bold shadow-sm">4</div>
                    <h2 className="text-xl font-semibold text-white">Taxonomy Data Grid</h2>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {/* Search Bar */}
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                      <input 
                        type="text" 
                        placeholder="Search taxonomy..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-teal-500 transition-colors"
                      />
                    </div>
                    
                    {/* Significance Toggle */}
                    <button 
                      onClick={() => setShowOnlySignificant(!showOnlySignificant)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors border ${showOnlySignificant ? 'bg-teal-500/10 border-teal-500/50 text-teal-400' : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'}`}
                    >
                      <Filter size={16} />
                      {showOnlySignificant ? 'Significant Only' : 'All Results'}
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse whitespace-nowrap">
                      <thead>
                        <tr className="bg-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                          {[
                            { key: 'taxon', label: 'Taxonomy' },
                            { key: 'mean_env1', label: 'Mean (Env A)' },
                            { key: 'mean_env2', label: 'Mean (Env B)' },
                            { key: 'log2fc', label: 'Log2FC' },
                            { key: 'padj', label: 'P-Adjusted' },
                            { key: 'significant', label: 'Status' },
                          ].map((col) => (
                            <th 
                              key={col.key} 
                              onClick={() => requestSort(col.key)}
                              className="px-6 py-4 font-semibold cursor-pointer hover:bg-slate-700/50 transition-colors group select-none"
                            >
                              <div className="flex items-center gap-2">
                                {col.label}
                                <ArrowUpDown size={14} className={`opacity-0 group-hover:opacity-100 transition-opacity ${sortConfig?.key === col.key ? 'opacity-100 text-teal-400' : ''}`} />
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {processedTableData.length > 0 ? (
                          processedTableData.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-800/30 transition-colors text-sm text-slate-300">
                              <td className="px-6 py-4 font-medium text-white">{row.taxon}</td>
                              <td className="px-6 py-4 font-mono">{row.mean_env1.toFixed(2)}</td>
                              <td className="px-6 py-4 font-mono">{row.mean_env2.toFixed(2)}</td>
                              <td className="px-6 py-4 font-mono">
                                <span className={row.log2fc > 1 ? 'text-teal-400' : row.log2fc < -1 ? 'text-pink-400' : ''}>
                                  {row.log2fc > 0 ? '+' : ''}{row.log2fc.toFixed(2)}
                                </span>
                              </td>
                              <td className="px-6 py-4 font-mono">{row.padj.toExponential(2)}</td>
                              <td className="px-6 py-4">
                                {row.significant ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-500/10 text-teal-400 border border-teal-500/20">
                                    Significant
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
                                    Not Significant
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                              No taxa found matching your filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </div>
          </motion.div>
        )}
      </div>
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; border-radius: 8px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; border-radius: 8px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #475569; }
      `}} />
    </main>
  );
}