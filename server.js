const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

// On déclare le PORT une seule fois ici
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ---------------------------------------------------------
// 1. CONNEXION À TA BASE DE DONNÉES CLOUD (MONGODB ATLAS)
// ---------------------------------------------------------
// On utilise soit la variable d'environnement de Render, soit ton lien direct
const mongoURI = process.env.MONGO_URI || 'mongodb+srv://nassimiikezbi_db_user:Code3966512@cluster0.t79nvm4.mongodb.net/cod_shield?appName=Cluster0';

mongoose.connect(mongoURI)
    .then(() => console.log('🟢 Base de données CLOUD connectée avec succès !'))
    .catch(err => console.error('🔴 Erreur de base de données :', err));

// ---------------------------------------------------------
// 2. LE SCHÉMA (Profil du "Fantôme")
// ---------------------------------------------------------
const customerSchema = new mongoose.Schema({
    phone: { type: String, required: true, unique: true },
    fingerprints: [String],
    rto_count: { type: Number, default: 0 }
});
const Customer = mongoose.model('Customer', customerSchema);

// ---------------------------------------------------------
// 3. LA ROUTE POUR VERIFIER UN CLIENT (Le Bouclier)
// ---------------------------------------------------------
app.post('/check-customer', async (req, res) => {
    try {
        const { phone, fingerprintId } = req.body;
        const suspect = await Customer.findOne({ $or: [{ phone: phone }, { fingerprints: fingerprintId }] });

        if (!suspect) {
            return res.json({ status: "OK", risk_score: 10, message: "Client inconnu. Risque faible." });
        }

        let riskScore = 50; 
        if (suspect.rto_count >= 1) riskScore = 75;
        if (suspect.rto_count >= 3) riskScore = 99;

        res.json({
            status: riskScore > 80 ? "BLOCKED" : "WARNING",
            risk_score: riskScore,
            rto_history: suspect.rto_count,
            message: riskScore > 80 ? "DANGER : Bloquez le Cash on Delivery." : "ATTENTION : Appelez pour confirmer."
        });
    } catch (error) {
        res.status(500).json({ error: "Erreur serveur" });
    }
});

// ---------------------------------------------------------
// 4. LA ROUTE POUR AJOUTER UN FANTOME (La Blacklist)
// ---------------------------------------------------------
app.post('/report-rto', async (req, res) => {
    try {
        const { phone, fingerprintId } = req.body;
        const updatedCustomer = await Customer.findOneAndUpdate(
            { phone: phone },
            { $inc: { rto_count: 1 }, $addToSet: { fingerprints: fingerprintId } },
            { new: true, upsert: true }
        );
        res.json({ message: "Fantôme enregistré !", data: updatedCustomer });
    } catch (error) {
        res.status(500).json({ error: "Erreur lors de l'enregistrement" });
    }
});

// Lancement du serveur (Utilise la variable PORT déclarée en haut)
app.listen(PORT, () => console.log(`🚀 Serveur actif sur le port ${PORT}`));