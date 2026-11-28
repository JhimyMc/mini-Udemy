require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 3004;

app.listen(PORT, () => {
    console.log(`Servicio de progreso ejecutándose en http://localhost:${PORT}`);
});
