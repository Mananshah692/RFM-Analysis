$(document).ready(function() {
    // Read the preloaded data from the body's data attribute
    const rfmDataString = $('body').data('rfm');
    let preloadedRfmData = null;

    if (rfmDataString && typeof rfmDataString === 'string' && rfmDataString.trim() !== '' && rfmDataString.trim() !== '[]') {
        try {
            preloadedRfmData = JSON.parse(rfmDataString);
        } catch (e) {
            console.error("Failed to parse RFM data:", e);
        }
    } else if (rfmDataString && typeof rfmDataString === 'object') {
        // Handle case where jQuery might auto-parse the data
        preloadedRfmData = rfmDataString;
    }

    if (preloadedRfmData && Array.isArray(preloadedRfmData) && preloadedRfmData.length > 0) {
        processAndRenderDashboard(preloadedRfmData);
    } else {
        console.error("RFM data not found or is empty.");
        showDataNotFoundError();
    }
});

function showDataNotFoundError() {
    $('#dashboard-content').hide();
    $('#error-container').html(`
        <div class="alert alert-danger" role="alert">
            <strong>Data Not Found!</strong> Could not load RFM analysis data. Please ensure the backend is running and the source CSV file is available.
        </div>
    `).show();
}

function processAndRenderDashboard(rfmData) {
    // 1. Assign Segments based on scores from the preloaded data
    rfmData.forEach(row => {
        const totalScore = row.R_Score + row.F_Score + row.M_Score;
        if (totalScore >= 12) row.Segment = 'Champions';
        else if (totalScore >= 9) row.Segment = 'Potential Loyalists';
        else if (totalScore >= 7) row.Segment = 'At-Risk Customers';
        else if (totalScore >= 5) row.Segment = 'Need Attention';
        else row.Segment = 'Hibernating';
    });

    // 2. Perform Analytics Calculations
    const segmentAnalytics = {};
    rfmData.forEach(row => {
        if (!segmentAnalytics[row.Segment]) {
            segmentAnalytics[row.Segment] = { count: 0, monetary: 0, recency: 0, frequency: 0 };
        }
        segmentAnalytics[row.Segment].count++;
        segmentAnalytics[row.Segment].monetary += row.Monetary;
        segmentAnalytics[row.Segment].recency += row.Recency;
        segmentAnalytics[row.Segment].frequency += row.Frequency;
    });

    // 3. Render Dashboard
    renderKPIs(segmentAnalytics);
    renderCharts(segmentAnalytics);
    renderTable(rfmData);

    // Show the dashboard content
    $('#dashboard-content').show();
}

function renderKPIs(analytics) {
    $('#champions-count').text((analytics['Champions']?.count || 0).toLocaleString());
    $('#loyal-count').text((analytics['Potential Loyalists']?.count || 0).toLocaleString());
    $('#at-risk-count').text((analytics['At-Risk Customers']?.count || 0).toLocaleString());
    $('#hibernating-count').text((analytics['Hibernating']?.count || 0).toLocaleString());
}

function renderCharts(analytics) {
    const segments = Object.keys(analytics).sort((a, b) => analytics[b].count - analytics[a].count);
    const segmentCounts = segments.map(s => analytics[s].count);
    const segmentMonetary = segments.map(s => analytics[s].monetary);

    // --- Segment Distribution Chart (Pie) ---
    const pieOptions = {
        series: segmentCounts,
        labels: segments,
        chart: { type: 'pie', height: 400 },
        legend: { position: 'bottom' },
        responsive: [{
            breakpoint: 480,
            options: {
                chart: { width: 200 },
                legend: { position: 'bottom' }
            }
        }]
    };
    $('#segment-pie-chart').empty();
    new ApexCharts($("#segment-pie-chart")[0], pieOptions).render();

    // --- Monetary by Segment Chart (Bar) ---
    const monetaryOptions = {
        series: [{ name: 'Total Monetary Value', data: segmentMonetary }],
        chart: { type: 'bar', height: 380, toolbar: { show: false } },
        plotOptions: { bar: { borderRadius: 4, horizontal: true } },
        dataLabels: { enabled: false },
        xaxis: { 
            categories: segments,
            labels: {
                formatter: function (val) {
                    if (val >= 10000000) return '₹' + (val / 10000000).toFixed(1) + 'Cr';
                    if (val >= 100000) return '₹' + (val / 100000).toFixed(1) + 'L';
                    return '₹' + val.toLocaleString('en-IN');
                }
            }
        },
        tooltip: { y: { formatter: (val) => `₹${val.toLocaleString('en-IN')}` } }
    };
    $('#monetary-chart').empty();
    new ApexCharts($("#monetary-chart")[0], monetaryOptions).render();

    // --- RFM Bubble Chart ---
    const bubbleSeries = segments.map(s => {
        const seg = analytics[s];
        return {
            name: s,
            data: [[
                seg.recency / seg.count,
                seg.frequency / seg.count,
                seg.monetary
            ]]
        };
    });

    const bubbleOptions = {
        series: bubbleSeries,
        chart: { type: 'bubble', height: 380, toolbar: { show: true } },
        dataLabels: { enabled: false },
        fill: { opacity: 0.8 },
        xaxis: {
            tickAmount: 10,
            title: { text: 'Average Recency (Lower is Better)' },
            reversed: true
        },
        yaxis: {
            max: (max) => max * 1.1,
            title: { text: 'Average Frequency (Higher is Better)' }
        },
        tooltip: {
            y: { title: { formatter: () => 'Avg Frequency:' }, formatter: (val) => val.toFixed(2) },
            x: { title: { formatter: () => 'Avg Recency:' }, formatter: (val) => val.toFixed(2) },
            z: { title: { formatter: () => 'Total Monetary:' }, formatter: (val) => `₹${val.toLocaleString('en-IN')}` }
        }
    };
    $('#bubble-chart').empty();
    new ApexCharts($("#bubble-chart")[0], bubbleOptions).render();
}

function renderTable(rfmData) {
    const tableBody = $('#rfm-table-body');
    tableBody.empty();
    let tableRowsHtml = '';
    rfmData.slice(0, 100).forEach(row => { // Show first 100 rows for performance
        tableRowsHtml += `<tr>
            <td>${row.ARN_CODE}</td>
            <td>${row.Recency.toFixed(0)}</td>
            <td>${row.Frequency.toFixed(0)}</td>
            <td>${row.Monetary.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}</td>
            <td>${row.R_Score}</td>
            <td>${row.F_Score}</td>
            <td>${row.M_Score}</td>
            <td><span class="badge bg-primary">${row.Segment}</span></td>
        </tr>`;
    });
    tableBody.html(tableRowsHtml);
}
