const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());

const PROXYCHECK_KEY = "1e57sn-017533-qlixz4-75p824";

// 1. FONCTION VPN (Améliorée pour prendre la bonne IP)
async function checkVPN(ip) {
    try {
        const response = await fetch("https://proxycheck.io/v2/" + ip + "?key=" + PROXYCHECK_KEY + "&vpn=1");
        const data = await response.json();
        return data[ip] && data[ip].proxy === "yes";
    } catch (e) { return false; }
}

// 2. CONNEXION DB
const mongoURI = process.env.MONGO_URI || 'mongodb+srv://nassimiikezbi_db_user:Code3966512@cluster0.t79nvm4.mongodb.net/cod_shield?appName=Cluster0';
mongoose.connect(mongoURI).then(() => console.log('🟢 Bouclier Connecté'));

const customerSchema = new mongoose.Schema({
    phone: { type: String, required: true, unique: true },
    fingerprints: [String],
    rto_count: { type: Number, default: 0 },
    last_ip: String,
    last_gpu: String
});
const Customer = mongoose.model('Customer', customerSchema);

// 3. ROUTE DE VERIFICATION
app.post('/check-customer', async (req, res) => {
    try {
        const { phone, fingerprintId, gpu } = req.body;
        // Correction IP : on prend la première de la liste
        const rawIP = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const customerIP = rawIP.split(',')[0].trim();
        
        let riskScore = 0;
        let reasons = [];

        const isUsingVpn = await checkVPN(customerIP);
        if (isUsingVpn) { riskScore += 40; reasons.push("VPN détecté"); }

        if (gpu) {
            const suspiciousGPUs = ["swiftshader", "virtualbox", "vmware", "software rasterizer", "llvmpipe"];
            const isEmulator = suspiciousGPUs.some(s => gpu.toLowerCase().includes(s));
            if (isEmulator) { riskScore += 50; reasons.push("Émulateur détecté (" + gpu + ")"); }
        }

        const suspect = await Customer.findOne({ $or: [{ phone }, { fingerprints: fingerprintId }] });
        if (suspect && suspect.rto_count >= 1) {
            riskScore += 60;
            reasons.push("Déjà signalé " + suspect.rto_count + " fois");
        }

        let status = "SAFE";
        if (riskScore >= 40) status = "WARNING";
        if (riskScore >= 80) status = "BLOCKED";

        res.json({
            status, risk_score: riskScore, reasons,
            details: { ip: customerIP, vpn: isUsingVpn, gpu: gpu || "Inconnu" }
        });
    } catch (error) { res.status(500).json({ error: "Erreur" }); }
});

// 4. ROUTE POUR TOUT VOIR (ADMIN)
app.get('/all-customers', async (req, res) => {
    try {
        const customers = await Customer.find().sort({ rto_count: -1 });
        res.json(customers);
    } catch (e) { res.status(500).json({ error: "Erreur" }); }
});

// 5. ROUTE REPORT
app.post('/report-rto', async (req, res) => {
    try {
        const { phone, fingerprintId, gpu } = req.body;
        const rawIP = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const customerIP = rawIP.split(',')[0].trim();

        const updated = await Customer.findOneAndUpdate(
            { phone },
            { 
                $inc: { rto_count: 1 }, 
                $addToSet: { fingerprints: fingerprintId },
                last_ip: customerIP,
                last_gpu: gpu
            },
            { returnDocument: 'after', upsert: true }
        );
        res.json({ message: "Signalé !", data: updated });
    } catch (e) { res.status(500).json({ error: "Erreur" }); }
});

app.listen(PORT, "0.0.0.0", () => console.log("🚀 Protection active sur port " + PORT));
