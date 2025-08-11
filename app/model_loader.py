# app/model_loader.py
import os
import joblib
import pandas as pd
from typing import Dict, List, Any

_model_cache = {
    "pipeline": None,
    "model_path": None,
}

def load_model(model_path: str):
    global _model_cache
    if _model_cache["pipeline"] is None or _model_cache["model_path"] != model_path:
        pipeline = joblib.load(model_path)
        _model_cache["pipeline"] = pipeline
        _model_cache["model_path"] = model_path
    return _model_cache["pipeline"]

def get_preprocessor(pipeline):
    return pipeline.named_steps.get("preprocessor", None)

def get_rf_model(pipeline):
    return pipeline.named_steps.get("model", None)

def get_input_columns_used_by_preprocessor(pipeline) -> Dict[str, List[str]]:
    """
    Returns the original column names the ColumnTransformer expects:
    { 'numerical': [...], 'categorical': [...] }
    """
    pre = get_preprocessor(pipeline)
    if pre is None:
        return {"numerical": [], "categorical": []}

    cols_num = []
    cols_cat = []
    for name, transformer, columns in pre.transformers_:
        if name == "num":
            cols_num = list(columns)
        elif name == "cat":
            cols_cat = list(columns)
    return {"numerical": cols_num, "categorical": cols_cat}

def get_feature_names_after_preprocessing(pipeline) -> List[str]:
    """
    Returns the feature names after the ColumnTransformer (numericals + one-hots).
    """
    pre = get_preprocessor(pipeline)
    if pre is None:
        return []
    cols = []
    # numerical pass-through names
    for name, transformer, columns in pre.transformers_:
        if name == "num":
            cols.extend(list(columns))
        elif name == "cat":
            ohe = transformer.named_steps.get("onehot")
            if ohe is None:
                continue
            cols.extend(list(ohe.get_feature_names_out(columns)))
    return cols

def get_onehot_mapping(pipeline) -> pd.DataFrame:
    """
    Build a tidy mapping: original categorical column + category → one-hot column + index.
    """
    pre = get_preprocessor(pipeline)
    if pre is None:
        return pd.DataFrame(columns=["original_column","category","onehot_feature","index_in_model_input"])

    num_cols = []
    cat_cols = []
    for name, transformer, columns in pre.transformers_:
        if name == "num":
            num_cols = list(columns)
        elif name == "cat":
            cat_cols = list(columns)
            ohe = transformer.named_steps.get("onehot")
    if not cat_cols:
        return pd.DataFrame(columns=["original_column","category","onehot_feature","index_in_model_input"])

    ohe = pre.named_transformers_['cat'].named_steps['onehot']
    all_feature_names = num_cols + list(ohe.get_feature_names_out(cat_cols))

    rows = []
    idx = len(num_cols)
    for col, cats in zip(cat_cols, ohe.categories_):
        for cat in cats:
            cat_val = cat.item() if hasattr(cat, "item") else cat
            rows.append({
                "original_column": col,
                "category": cat_val,
                "onehot_feature": all_feature_names[idx],
                "index_in_model_input": int(idx),
            })
            idx += 1
    return pd.DataFrame(rows)
