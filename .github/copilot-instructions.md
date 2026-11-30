# Copilot Instructions

## Project overview

This workspace contains the **Fake URL Detection using ML** web application, with three parts:

1. `ml/` — A Python FastAPI inference microservice built on `ml/ml_file/feature_extractor.py`, `ml/ml_file/extended_features.py`, and `ml/ml_file/mp_final.ipynb`. The proposed model is a hybrid LightGBM classifier using TF-IDF and lexical features to predict `benign`, `defacement`, `malware`, or `phishing`.
2. `backend/` — A Node.js and Express REST API backed by MongoDB with Mongoose. It uses JWT authentication and Role-Based Access Control (RBAC) with `user` and `admin` roles.
3. `frontend/` — A React (Vite) and Tailwind CSS cybersecurity web app, featuring a main URL search scanner, explainable feature breakdown, scan history, false-positive reporting, and an admin analytics and review dashboard.

## Guidance for future edits

- Preserve the exact feature ordering defined in `ml/ml_file/mp_final.ipynb` wherever features are generated, transformed, or passed to the model. Keep training and inference feature order consistent.
- Never hardcode secrets, including JWT signing keys, credentials, or API keys. Read secrets from environment configuration and keep them out of source control.
