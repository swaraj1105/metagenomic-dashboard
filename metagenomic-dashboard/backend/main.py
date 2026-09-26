from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import numpy as np
from scipy import stats
from statsmodels.stats.multitest import multipletests
import hashlib

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/analyze")
async def analyze_csv(file: UploadFile = File(...)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed.")

    try:
        # 1. READ ONLY THE FIRST 5 ROWS TO MAP THE COLUMNS
        preview_df = pd.read_csv(file.file, nrows=5)
        
        string_cols = preview_df.select_dtypes(include=['object']).columns
        taxon_col = string_cols[0] if len(string_cols) > 0 else preview_df.columns[0]

        numeric_cols = preview_df.select_dtypes(include=[np.number]).columns
        
        if len(numeric_cols) < 6:
            raise HTTPException(
                status_code=400, 
                detail=f"Dataset too small. Found {len(numeric_cols)} numeric columns, but need at least 6."
            )

        env1_cols = numeric_cols[0:3].tolist()
        env2_cols = numeric_cols[3:6].tolist()
        columns_to_keep = [taxon_col] + env1_cols + env2_cols

        # 2. REWIND AND LOAD ONLY THE 7 REQUIRED COLUMNS
        file.file.seek(0)
        df = pd.read_csv(file.file, usecols=columns_to_keep)

        # 3. CHUNKED HASHING
        file.file.seek(0)
        hasher = hashlib.sha256()
        while chunk := file.file.read(8192):
            hasher.update(chunk)
        file_hash = hasher.hexdigest()

        # 4. PERFORM STATISTICAL MATH WITH NAN SANITIZATION
        results = []
        p_values = []

        for index, row in df.iterrows():
            env1_data = row[env1_cols].astype(float).values.copy()
            env2_data = row[env2_cols].astype(float).values.copy()
            
            env1_data += 0.01
            env2_data += 0.01
            
            mean1 = np.mean(env1_data)
            mean2 = np.mean(env2_data)
            
            # Catch Infinity/NaN in Log2FC
            log2fc = float(np.log2(mean2 / mean1))
            if np.isnan(log2fc) or np.isinf(log2fc):
                log2fc = 0.0
            
            t_stat, p_val = stats.ttest_ind(env2_data, env1_data)
            
            # Catch NaN in P-Values (caused by 0 variance)
            if np.isnan(p_val):
                p_val = 1.0
                
            p_values.append(p_val)
            
            results.append({
                "taxon": str(row[taxon_col]),
                "log2fc": float(round(log2fc, 4)),
                "mean_env1": float(round(mean1, 2)),
                "mean_env2": float(round(mean2, 2))
            })
            
        reject, pvals_corrected, _, _ = multipletests(p_values, alpha=0.05, method='fdr_bh')
        
        for i, res in enumerate(results):
            res["p_value"] = float(p_values[i])
            
            # Catch NaN in Adjusted P-Values
            padj = float(pvals_corrected[i])
            if np.isnan(padj):
                padj = 1.0
                
            res["padj"] = padj
            res["neg_log10_padj"] = float(round(-np.log10(padj + 1e-300), 2))
            
            # Catch edge cases in boolean rejection array
            res["significant"] = bool(reject[i]) if not np.isnan(reject[i]) else False

        return {
            "hash": file_hash,
            "data": results
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))