const express = require('express');
const cors = require('cors');
const app = express();
const PORT = 8081;

// 1. Enable CORS so your Angular app (on port 4200) can securely pull data
app.use(cors({
    origin: 'http://localhost:4200'
}));

app.use(express.json());

// 2. FIXED HELPER: Safely extracts the actual values out of the MuleSoft arrays
const extractField = (field) => {
    if (field === null || field === undefined) return null;
    // If it's an array, grab the item at index 0 (e.g., ["John"] becomes "John")
    if (Array.isArray(field)) return field.length > 0 ? field[0] : null;
    return field;
};

// 3. Main Experience API Endpoint called by Angular
app.get('/api/experience/patient/:id', async (req, res) => {
    const patientId = req.params.id;

    try {
        console.log(`\n======================================================`);
        console.log(`[Experience API] Request from Angular for Patient ID: ${patientId}`);
        console.log(`======================================================`);

        // 4. Call your MuleSoft Process API (Running on port 8082)
        const processApiUrl = `http://localhost:8082/api/patient-summary/${patientId}`;
        const response = await fetch(processApiUrl);

        if (!response.ok) {
            console.error(`[Experience API] MuleSoft Process API returned error status: ${response.status}`);
            return res.status(response.status).json({
                success: false,
                message: `Underlying Process API returned an error code: ${response.status}`
            });
        }

        // 5. Parse incoming text stream from MuleSoft as a real JavaScript Object
        const processData = await response.json();
        
        console.log("\n[MULESOFT TELEMETRY DATA RECEIVED]:");
        console.log(JSON.stringify(processData, null, 2));
        console.log(`------------------------------------------------------\n`);

        // 6. Map and flatten Mule data fields using the fixed field[0] extractor
        const experienceLayerPayload = {
            "patient_id": processData.patientId || patientId,
            "first_Name": extractField(processData.demographics?.firstName) || "Unknown",
            "last_Name": extractField(processData.demographics?.lastName) || "",
            "birth_date": extractField(processData.demographics?.dob) || "N/A",
            "gender": extractField(processData.demographics?.gender) || "N/A",
            "vitals": {
                "vitalsId": Number(extractField(processData.clinicalMetrics?.vitals_id)) || 0, 
                "bloodPressure": extractField(processData.clinicalMetrics?.bloodPressure) || "0/0",
                "heartRate": Number(extractField(processData.clinicalMetrics?.heartRate)) || 0,
                "recordedAt": extractField(processData.clinicalMetrics?.lastChecked) || new Date().toISOString(),
                "status": "Normal" 
            }
        };

        // 7. Calculate vital health warning thresholds
        const hr = experienceLayerPayload.vitals.heartRate;
        if (hr > 100 || hr < 60) {
            experienceLayerPayload.vitals.status = "Critical";
            console.log(`⚠️  [Alert Triggered] Patient ${patientId} shows out-of-bounds heart telemetry: ${hr} bpm`);
        }

        console.log(`[Experience API] Successfully transformed data. Sending payload to Angular Frontend.`);
        
        // 8. Send structured clean JSON response straight to Angular UI
        res.status(200).json(experienceLayerPayload);

    } catch (error) {
        console.error("\n❌ [Experience API Server Crash Exception]:", error);
        res.status(500).json({ 
            success: false, 
            message: "Experience API failed to connect to MuleSoft." 
        });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Experience API Layer successfully active on http://localhost:${PORT}`);
});
