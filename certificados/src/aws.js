// Integración opcional con AWS (CloudWatch Logs y Amazon S3).
// Solo se activa con AWS_ENABLED=true (docker-compose.aws.yml).
// Sin esa variable (por ejemplo, en GitHub Actions) el servicio funciona igual que antes.
const crypto = require('crypto');

const habilitado = process.env.AWS_ENABLED === 'true';
const region = process.env.AWS_REGION || 'us-east-1';
const servicio = process.env.SERVICE_NAME || 'desconocido';

let cloudWatch = null;
let logs = null;

if (habilitado) {
    logs = require('@aws-sdk/client-cloudwatch-logs');
    cloudWatch = new logs.CloudWatchLogsClient({ region });
}

// Middleware: registra en CloudWatch cada petición HTTP terminada.
// No guarda el cuerpo de la petición ni datos personales.
function registrarPeticiones(req, res, next) {
    if (!habilitado) return next();

    const inicio = Date.now();

    res.on('finish', () => {
        const logGroupName = process.env.CLOUDWATCH_LOG_GROUP;
        if (!logGroupName) return;

        const evento = {
            timestamp: Date.now(),
            message: JSON.stringify({
                timestamp: new Date().toISOString(),
                servicio,
                method: req.method,
                path: req.originalUrl,
                statusCode: res.statusCode,
                durationMs: Date.now() - inicio
            })
        };

        cloudWatch.send(new logs.PutLogEventsCommand({
            logGroupName,
            logStreamName: servicio,
            logEvents: [evento]
        })).catch(error => {
            console.error('Error enviando registro a CloudWatch:', error.message);
        });
    });

    next();
}

// Guarda en S3 una copia del certificado emitido, como JSON de una sola línea
// (formato que Athena puede leer). Incluye un hash SHA-256 para verificar su integridad.
// Si S3 falla, el certificado ya quedó en PostgreSQL y la API responde igual.
async function guardarCertificadoEnS3(certificado) {
    const bucket = process.env.S3_BUCKET;
    if (!habilitado || !bucket) return false;

    const documento = {
        codigo: certificado.codigo,
        inscripcion_id: certificado.inscripcion_id,
        estudiante_id: certificado.estudiante_id,
        curso_id: certificado.curso_id,
        fecha_emision: new Date(certificado.fecha_emision).toISOString(),
        emitido_por: 'mini-Udemy'
    };
    documento.hash_sha256 = crypto
        .createHash('sha256')
        .update(JSON.stringify(documento))
        .digest('hex');

    try {
        const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
        const s3 = new S3Client({
            region,
            forcePathStyle: process.env.AWS_S3_FORCE_PATH_STYLE === 'true'
        });
        await s3.send(new PutObjectCommand({
            Bucket: bucket,
            Key: `certificados/${documento.codigo}.json`,
            Body: JSON.stringify(documento),
            ContentType: 'application/json'
        }));
        console.log(`Certificado ${documento.codigo} guardado en s3://${bucket}/certificados/`);
        return true;
    } catch (error) {
        console.error('Error guardando el certificado en S3:', error.message);
        return false;
    }
}

module.exports = { registrarPeticiones, guardarCertificadoEnS3 };
