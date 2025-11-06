from flask import Flask, render_template
import pandas as pd
import json

app = Flask(__name__)
app.secret_key = "9yukked$145otf3ne8s60m1w"

def score_from_percentile(p, reverse=False):
    if reverse:
        if p <= 0.2: return 5
        elif p <= 0.4: return 4
        elif p <= 0.6: return 3
        elif p <= 0.8: return 2
        else: return 1
    else:
        if p <= 0.2: return 1
        elif p <= 0.4: return 2
        elif p <= 0.6: return 3
        elif p <= 0.8: return 4
        else: return 5

def perform_rfm_analysis():
    """
    Reads the raw data, performs RFM analysis, and returns the results
    as a JSON string.
    """
    try:
        df = pd.read_csv('static/RFM_ON_MFD.csv')
    except FileNotFoundError:
        print("Error: RFM_ON_MFD.csv not found. Please make sure the file is in the same directory.")
        return None

    # Ensure the column names are correct
    arn_col = 'ARN_CODE'
    month_col = 'MONTH_YEAR'
    amount_col = 'NJ_AMC_NET_SIP_AMOUNT'

    # Convert MONTH_YEAR to datetime for calculations
    df[month_col] = pd.to_datetime(df[month_col], format='%Y-%m', errors='coerce')

    # All unique ARNs
    all_arns_df = pd.DataFrame(df[arn_col].unique(), columns=[arn_col])

    # --- Monetary Calculation (All Data) ---
    monetary_df = df.groupby(arn_col)[amount_col].sum().reset_index()
    monetary_df.rename(columns={amount_col: 'Monetary'}, inplace=True)

    # --- Recency & Frequency (Only positive SIPs) ---
    df_positive_sip = df[df[amount_col] > 0].copy()

    # Recency
    recency_df = df_positive_sip.groupby(arn_col)[month_col].max().reset_index()
    recency_df.rename(columns={month_col: 'Last_Transaction_Month'}, inplace=True)

    latest_month = df[month_col].max()
    recency_df['Recency'] = (latest_month.year - recency_df['Last_Transaction_Month'].dt.year) * 12 + \
                            (latest_month.month - recency_df['Last_Transaction_Month'].dt.month)
    recency_df = recency_df[[arn_col, 'Recency']]

    # Frequency
    frequency_df = df_positive_sip.groupby(arn_col)[month_col].nunique().reset_index()
    frequency_df.rename(columns={month_col: 'Frequency'}, inplace=True)

    # --- Combine All RFM Metrics ---
    rfm = all_arns_df.merge(recency_df, on=arn_col, how='left')
    rfm = rfm.merge(frequency_df, on=arn_col, how='left')
    rfm = rfm.merge(monetary_df, on=arn_col, how='left')

    # Fill missing values
    rfm['Recency'] = rfm['Recency'].fillna(rfm['Recency'].max() + 1)
    rfm['Frequency'] = rfm['Frequency'].fillna(0)
    rfm['Monetary'] = rfm['Monetary'].fillna(0)

    # --- RFM Scoring ---
    rfm['R_percentile'] = rfm['Recency'].rank(pct=True)
    rfm['F_percentile'] = rfm['Frequency'].rank(pct=True)
    rfm['M_percentile'] = rfm['Monetary'].rank(pct=True)

    rfm['R_Score'] = rfm['R_percentile'].apply(lambda p: score_from_percentile(p, reverse=True))
    rfm['F_Score'] = rfm['F_percentile'].apply(score_from_percentile)
    rfm['M_Score'] = rfm['M_percentile'].apply(score_from_percentile)

    # Convert DataFrame to a JSON string using to_json
    result_json_string = rfm[['ARN_CODE', 'Recency', 'Frequency', 'Monetary', 'R_Score', 'F_Score', 'M_Score']].to_json(orient='records')
    
    return result_json_string

@app.route('/')
def index():
    rfm_data_json = perform_rfm_analysis()
    # Pass the JSON string directly to the template
    return render_template('rfm_home.html', rfm_data_json=rfm_data_json)

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8080, debug=True)
