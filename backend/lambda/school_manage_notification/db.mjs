/**
 * File: backend/lambda/school_manage_notification/db.mjs
 * Description: PostgreSQL Pool Manager using AWS SSM Parameter Store with local fallback.
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import pkg from 'pg';

const { Pool } = pkg;
const SSM_PARAM_NAME = 'School-data';
let pool = null;
let poolPromise = null;

async function getCredentials() {
    try {
        const client = new SSMClient({ region: process.env.AWS_REGION || 'ap-south-1' });
        const command = new GetParameterCommand({
            Name: SSM_PARAM_NAME,
            WithDecryption: true
        });
        const response = await client.send(command);
        return JSON.parse(response.Parameter.Value);
    } catch (e) {
        // Fallback to environment variables if SSM unavailable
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
            ssl: process.env.NODE_ENV === 'development' ? false : { rejectUnauthorized: false }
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
        if (orgId) {
            await client.query("SELECT set_config('app.current_org_id', $1::text, true)", [String(orgId)]);
        }
        const res = await client.query(queryText, values);
        await client.query('COMMIT');
        return res.rows?.[0]?.p_result || res.rows || { success: true };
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
    const client = await p.connect();
    try {
        const res = await client.query(queryText, values);
        return res.rows;
    } catch (err) {
        console.error('[DB QUERY RAW ERROR]', err);
        throw err;
    } finally {
        client.release();
    }
}
