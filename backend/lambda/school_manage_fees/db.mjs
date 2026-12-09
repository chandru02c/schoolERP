/**
 * File: backend/lambda/school_manage_fees/db.mjs
 * Description: PostgreSQL Pool Manager using AWS SSM Parameter Store with local fallback.
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import pkg from 'pg';

const { Pool } = pkg;
const SSM_PARAM_NAME = 'School-data';
const ssmClient = new SSMClient({ region: process.env.AWS_REGION || 'ap-south-1' });
let pool = null;
let poolPromise = null;

async function getCredentials() {
    try {
        const command = new GetParameterCommand({
            Name: SSM_PARAM_NAME,
            WithDecryption: true
        });
        const response = await ssmClient.send(command);
        return JSON.parse(response.Parameter.Value);
    } catch (e) {
        return {
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 5432,
            database: process.env.DB_NAME || 'school_erp_db',
            username: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || 'postgres'
        };
    }
}

export async function getPool() {
    if (pool) return pool;
    if (!poolPromise) {
        poolPromise = (async () => {
            const creds = await getCredentials();
            const createdPool = new Pool({
                host: creds.host,
                port: creds.port || 5432,
                database: creds.database,
                user: creds.username,
                password: creds.password,
                max: Number(process.env.DB_POOL_MAX) || 2,
                idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT) || 10000,
                connectionTimeoutMillis: 5000,
                allowExitOnIdle: true,
                ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false }
            });
            createdPool.on('error', (err) => console.error('[DB POOL ERROR]', err));
            pool = createdPool;
            return pool;
        })().catch((err) => {
            poolPromise = null;
            throw err;
        });
    }
    return poolPromise;
}

export async function dbQuery(queryText, values) {
    const p = await getPool();
    try {
        const res = await p.query(queryText, values);
        const rawResult = res.rows?.length > 0 ? res.rows[0].result : null;
        return typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
    } catch (err) {
        console.error('[DB QUERY ERROR]', err);
        throw err;
    }
}

export async function dbExecute(queryText, values, orgId) {
    const p = await getPool();
    const client = await p.connect();
    let releaseError = null;
    try {
        await client.query('BEGIN');
        if (orgId) {
            await client.query("SELECT set_config('app.current_org_id', $1::text, true)", [String(orgId)]);
        }
        const res = await client.query(queryText, values);
        await client.query('COMMIT');
        if (res.rows?.length > 0 && res.rows[0].p_response !== undefined) {
            const rawResponse = res.rows[0].p_response;
            return typeof rawResponse === 'string' ? JSON.parse(rawResponse) : rawResponse;
        }
        return res.rows || { success: true };
    } catch (err) {
        try {
            await client.query('ROLLBACK');
        } catch (rbErr) {
            releaseError = rbErr;
            console.error('[DB ROLLBACK ERROR]', rbErr);
        }
        console.error('[DB EXECUTE ERROR]', err);
        throw err;
    } finally {
        client.release(releaseError || undefined);
    }
}

export async function dbQueryRaw(queryText, values) {
    const p = await getPool();
    try {
        const res = await p.query(queryText, values);
        return res.rows;
    } catch (err) {
        console.error('[DB QUERY RAW ERROR]', err);
        throw err;
    }
}
