/**
 * File: db.mjs
 * Lambda: school_manage_section
 * Description: PostgreSQL Pool Manager using AWS SSM Parameter Store.
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import pkg from 'pg';

const { Pool } = pkg;

const SSM_PARAM_NAME = 'School-data';
let pool = null;
let poolPromise = null;

async function getCredentials() {
    const client = new SSMClient({ region: process.env.AWS_REGION || 'ap-south-1' });
    const command = new GetParameterCommand({
        Name: SSM_PARAM_NAME,
        WithDecryption: true
    });
    const response = await client.send(command);
    return JSON.parse(response.Parameter.Value);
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
            ssl: {
                rejectUnauthorized: false
            }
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

export async function dbExecute(queryText, values, orgId) {
    const p = await getPool();
    const client = await p.connect();
    let releaseError = null;
    try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.current_org_id', $1::text, true)", [String(orgId)]);
        const res = await client.query(queryText, values);
        await client.query('COMMIT');
        const rawResponse = res.rows?.length > 0 ? res.rows[0].p_response : null;
        return typeof rawResponse === 'string' ? JSON.parse(rawResponse) : rawResponse;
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
