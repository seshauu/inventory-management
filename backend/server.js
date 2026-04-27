const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const nodemailer = require("nodemailer");
const { Pool } = require("pg");
const xlsx = require("xlsx");
const path = require("path");
const fs = require("fs");

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Serve static frontend files from dist folder
app.use(express.static(path.join(__dirname, '../dist')));

// PostgreSQL connection
const pool = new Pool({
  user: "postgres", // change this
  host: "127.0.0.1",
  database: "Store_Management_System",
  password: "12345", // change this
  port: 5432,
});



// 🌐 Get the local network IP address for email links
function getLocalNetworkIP() {
  const os = require('os');
  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (localhost) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost'; // Fallback
}

const SERVER_PORT = 80;
const LOCAL_IP = getLocalNetworkIP();
// Port 80 is default HTTP, so omit it from URLs for cleaner links
const BASE_URL = process.env.BASE_URL || `http://10.244.94.130`;

console.log(`📡 Server will use BASE_URL for emails: ${BASE_URL}`);
// 📧 No default approver email - all emails must come from Excel

// 🚀 Configure Nodemailer transporter
// NOTE: Using Renault SMTP if available, falling back to Gmail
const transporter = nodemailer.createTransport({
  host: "asmtp1.renault.fr",
  port: 25,
  secure: false, // TLS if needed
  tls: {
    rejectUnauthorized: false
  }
});

// Fallback check for Gmail if Renault SMTP fails (uncomment and configure if needed)
/*
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "kishore.rnaipl@gmail.com",
    pass: "xxbwotrbsczgsvue",
  },
});
*/

// 📂 Load Approver Excel Data
let approverData = { "Line 1": [], "Line 2": [] };

function loadApprovers() {
  const filePath = path.join(__dirname, "..", "mail id list.xlsx");
  if (fs.existsSync(filePath)) {
    try {
      const workbook = xlsx.readFile(filePath);

      // Helper to parse sheets
      const parseSheet = (sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) return [];
        // Use header: 1 to get raw rows as arrays
        return xlsx.utils.sheet_to_json(sheet, { header: 1 });
      };

      approverData["Line 1"] = parseSheet("Line 1");
      approverData["Line 2"] = parseSheet("Line 2");
      console.log("✅ Approver Excel loaded successfully");
    } catch (err) {
      console.error("❌ Error reading Approver Excel:", err.message);
    }
  } else {
    console.warn("⚠️ Approver Excel file not found at:", filePath);
  }
}

loadApprovers();

// Helper to find approvers
function findApprovers(shop, zone, group) {
  const shopStr = String(shop || "").trim();
  const lineKey = shopStr.includes("Line 1") ? "Line 1" : "Line 2";
  const rows = approverData[lineKey] || [];

  if (rows.length < 4) {
    console.error("❌ ERROR: Approver Excel not loaded or has no data for line:", lineKey);
    throw new Error(`No approver data available for ${lineKey}`);
  }

  const targetZone = String(zone || "").trim().toLowerCase();
  const groupUpper = String(group || "").toUpperCase();

  console.log(`🔍 Looking for approvers: Shop=${lineKey}, Zone="${zone}", Group="${group}"`);

  // Line 1 and Line 2 have different structures
  let zoneCol, isSecondaryGroup, requesterCol, approver1Col, commonCol;

  if (lineKey === "Line 1") {
    // Line 1: Zone at col 1, Groups A/B
    zoneCol = 1;
    isSecondaryGroup = groupUpper.includes("B");
    if (isSecondaryGroup) {
      // Group B: columns 5, 6, 7
      requesterCol = 5;
      approver1Col = 6;
      commonCol = 7;
    } else {
      // Group A: columns 2, 3, 4
      requesterCol = 2;
      approver1Col = 3;
      commonCol = 4;
    }
  } else {
    // Line 2: Zone at col 0, Groups D/E
    zoneCol = 0;
    isSecondaryGroup = groupUpper.includes("E");
    if (isSecondaryGroup) {
      // Group E: columns 4, 5, 6
      requesterCol = 4;
      approver1Col = 5;
      commonCol = 6;
    } else {
      // Group D: columns 1, 2, 3
      requesterCol = 1;
      approver1Col = 2;
      commonCol = 3;
    }
  }

  console.log(`📋 Using columns: Zone=${zoneCol}, Requester=${requesterCol}, Approver1=${approver1Col}, Common=${commonCol}`);

  // Data starts from index 3 based on inspection
  const row = rows.find((r, idx) => {
    if (idx < 3) return false;
    const rowZone = String(r[zoneCol] || "").trim().toLowerCase();
    // Use partial matching: "engine sub - l1" should match "engine sub"
    return rowZone.includes(targetZone) || targetZone.includes(rowZone);
  });

  if (row) {
    const requester = row[requesterCol];
    const approver1 = row[approver1Col];
    const common = row[commonCol];

    console.log(`🎯 Found approvers: Requester=${requester}, Approver1=${approver1}, Common=${common}`);

    // Validate that all emails were found
    if (!requester || !approver1 || !common) {
      console.error(`❌ ERROR: Missing email data in Excel for zone "${zone}":`, { requester, approver1, common });
      throw new Error(`Incomplete approver data for zone "${zone}"`);
    }

    return {
      requester,
      approver1,
      common
    };
  }

  console.error(`❌ ERROR: No matching zone found for "${zone}" in ${lineKey} sheet`);
  console.error(`Available zones in ${lineKey}:`, rows.slice(3).map(r => r[zoneCol]).filter(z => z));
  throw new Error(`No approver found for zone "${zone}" in ${lineKey}`);
}

// 🧩 Helper function: Send approval email
async function sendApprovalEmail(order) {
  const acceptLink = `${BASE_URL}/api/order/${order.id}/accept`;
  const declineLink = `${BASE_URL}/api/order/${order.id}/decline`;

  const orderListHTML = order.cart
    .map(
      (item) => `
        <li style="background:#fffa93;padding:6px;margin:4px 0;border-radius:4px;">
          <b>${item.partNumber || ""}</b> - ${item.description || ""} (x${item.quantity})
        </li>`
    )
    .join("");

  const html = `
    <div style="font-family:Arial, sans-serif;color:#222;">
      <h2>🛒 New Order Request - #${order.number}</h2>
      <p><strong>Name:</strong> ${order.userDetails.name}</p>
      <p><strong>Emp ID:</strong> ${order.userDetails.empId}</p>
      <p><strong>Department:</strong> ${order.userDetails.dept}</p>
      <p><strong>Shop:</strong> ${order.userDetails.shop || "N/A"}</p>
      <p><strong>Zone:</strong> ${order.userDetails.zone}</p>
      <p><strong>Date:</strong> ${order.date}</p>
      <hr/>
      <h3>🧾 Order Items:</h3>
      <ul>${orderListHTML}</ul>
      <hr/>
      <p><b>Please review and take action below:</b></p>
      <div style="margin-top:20px;">
        <a href="${acceptLink}"
          style="padding:10px 15px;background:green;color:white;border-radius:5px;text-decoration:none;margin-right:10px;">
          ✅ Approve
        </a>
        <a href="${declineLink}"
          style="padding:10px 15px;background:red;color:white;border-radius:5px;text-decoration:none;">
          ❌ Decline
        </a>
      </div>
    </div>
  `;

  try {
    const fromName = order.userDetails?.name || "Store Order System";
    const info = await transporter.sendMail({
      from: `"${fromName} 🏭" <${order.requesterEmail || 'noreply@renault.com'}>`,
      to: order.approverEmail,
      subject: `🔔 Order #${order.number} - Approval Required`,
      html,
    });
    console.log("📧 Approval email sent to:", order.approverEmail, "Status:", info.response);
  } catch (err) {
    console.error("❌ Email failed:", err.message);
  }
}

// 🏠 Root endpoint
app.get("/", (req, res) => {
  res.send("<h1>🏪 Store Management System API is Running</h1><p>Dashboard: /api/orders</p>");
});

// 📦 Save delivery details to orders table (JSONB column)
app.post("/api/order/:id/deliver", async (req, res) => {
  const { deliveredItems, status } = req.body;
  console.log(`📦 Delivery request for order ${req.params.id}, status: ${status}`);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Get existing delivered_items from database
    const existingOrder = await client.query(
      'SELECT delivered_items FROM orders WHERE id = $1',
      [req.params.id]
    );

    let allDeliveredItems = [];
    if (existingOrder.rows.length > 0 && existingOrder.rows[0].delivered_items) {
      allDeliveredItems = existingOrder.rows[0].delivered_items;
    }

    // Add new delivered items with timestamp
    const batchTimestamp = new Date().toISOString();
    const newDeliveredItems = deliveredItems
      .filter(item => item.deliveredQty > 0)
      .map(item => ({
        ...item,
        deliveryDate: batchTimestamp
      }));

    allDeliveredItems = [...allDeliveredItems, ...newDeliveredItems];

    // Update order with new status and delivered items
    await client.query(
      'UPDATE orders SET status = $1, delivered_items = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      [status, JSON.stringify(allDeliveredItems), req.params.id]
    );

    // 📉 Deduct stock from products table
    for (const item of deliveredItems) {
      if (item.deliveredQty > 0) {
        await client.query(`
          UPDATE products 
          SET current_stock = GREATEST(0, current_stock - $1),
              updated_at = CURRENT_TIMESTAMP
          WHERE LOWER(part_number) = LOWER($2)
        `, [Number(item.deliveredQty), String(item.partNumber).trim()]);
      }
    }

    await client.query('COMMIT');
    console.log(`✅ Order ${req.params.id} delivery saved and stock deducted`);
    res.json({ success: true, message: "Delivery saved successfully" });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error("❌ Error saving delivery:", err);
    res.status(500).json({ error: "Failed to save delivery details" });
  } finally {
    client.release();
  }
});

// 📦 Save collection history to orders table (JSONB column)
app.post("/api/order/:id/collection", async (req, res) => {
  const { collectedBy, collectionType } = req.body;
  console.log(`👤 Collection request for order ${req.params.id}: ${collectionType} by ${collectedBy}`);
  const client = await pool.connect();

  try {
    // Get existing collection_history from database
    const existingOrder = await client.query(
      'SELECT collection_history FROM orders WHERE id = $1',
      [req.params.id]
    );

    let collectionHistory = [];
    if (existingOrder.rows.length > 0 && existingOrder.rows[0].collection_history) {
      collectionHistory = existingOrder.rows[0].collection_history;
    }

    // Add new collection entry
    const newCollection = {
      collectedBy: collectedBy,
      type: collectionType,
      timestamp: new Date().toLocaleString()
    };

    collectionHistory.push(newCollection);

    // Update order with new collection history
    await client.query(
      'UPDATE orders SET collection_history = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [JSON.stringify(collectionHistory), req.params.id]
    );

    console.log(`✅ Collection recorded for order ${req.params.id}: ${collectionType} by ${collectedBy}`);
    res.json({ success: true, collection: newCollection });
  } catch (err) {
    console.error("❌ Error saving collection:", err);
    res.status(500).json({ error: "Failed to save collection history" });
  } finally {
    client.release();
  }
});

// 📦 Create new order (from frontend)
app.post("/api/order", async (req, res) => {
  const { userDetails, cart, category } = req.body;

  if (!userDetails || !cart || cart.length === 0) {
    return res.status(400).json({ error: "Invalid order data" });
  }

  const orderId = Date.now().toString();
  const orderNumber = Math.floor(1000 + Math.random() * 9000);
  const orderDate = userDetails.date || new Date().toISOString().split('T')[0];

  let client;
  try {
    client = await pool.connect();
    console.log("📥 Receiving new order:", JSON.stringify(req.body, null, 2));
    await client.query('BEGIN');

    const { approver1, common, requester } = findApprovers(userDetails.shop, userDetails.zone, userDetails.group);
    const initialStatus = "Pending (Approver 1)";

    // Insert order with empty JSONB arrays for delivered_items and collection_history
    const orderQuery = `
      INSERT INTO orders (id, order_number, order_date, user_name, emp_id, department, shop, zone, user_group, category, status, delivered_items, collection_history, approver1_email, common_approver_email, requester_email)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
    `;

    await client.query(orderQuery, [
      orderId,
      orderNumber,
      orderDate,
      userDetails.name,
      userDetails.empId,
      userDetails.dept,
      userDetails.shop,
      userDetails.zone,
      userDetails.group,
      category || "Unknown",
      initialStatus,
      JSON.stringify([]),
      JSON.stringify([]),
      approver1,
      common,
      requester
    ]);

    // Insert order items
    const itemQuery = `
      INSERT INTO order_items (order_id, part_number, description, quantity)
      VALUES ($1, $2, $3, $4)
    `;

    for (const item of cart) {
      await client.query(itemQuery, [
        orderId,
        item.partNumber,
        item.description,
        item.quantity
      ]);
    }

    await client.query('COMMIT');
    console.log("🏁 Order COMMITTED to database:", orderId);

    // Create order object for email
    const newOrder = {
      id: orderId,
      number: orderNumber,
      date: orderDate,
      userDetails,
      cart,
      approverEmail: approver1,
      requesterEmail: requester,
      status: initialStatus
    };

    // Send async email to Approver 1
    sendApprovalEmail(newOrder);

    res.json({ success: true, message: "✅ Order submitted for approval!" });

  } catch (err) {
    if (client) await client.query('ROLLBACK');
    console.error("❌ ERROR in POST /api/order:");
    console.error("   Message:", err.message);
    console.error("   Stack:", err.stack);
    console.error("   Payload:", JSON.stringify(req.body, null, 2));
    res.status(500).json({ error: "Failed to save order", details: err.message });
  } finally {
    if (client) client.release();
  }
});

// ✅ Approve order
app.get("/api/order/:id/accept", async (req, res) => {
  const client = await pool.connect();

  try {
    const result = await client.query(
      'UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['Approved', req.params.id]
    );

    if (result.rows.length === 0) {
      return res.send("<h2>❌ Invalid Order ID</h2>");
    }

    const order = result.rows[0];

    console.log(`✅ Order #${order.order_number} approved`);
    res.send(`
      <h2>✅ Order #${order.order_number} Approved Successfully!</h2>
      <p>This order is now marked as <strong>Approved</strong>.</p>
    `);
  } catch (err) {
    console.error("❌ Database error:", err);
    res.send("<h2>❌ Error updating order</h2>");
  } finally {
    client.release();
  }
});

// ❌ Decline order
app.get("/api/order/:id/decline", async (req, res) => {
  const client = await pool.connect();

  try {
    const result = await client.query(
      'UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['Rejected', req.params.id]
    );

    if (result.rows.length === 0) {
      return res.send("<h2>❌ Invalid Order ID</h2>");
    }

    const order = result.rows[0];

    console.log(`❌ Order #${order.order_number} declined`);
    res.send(`<h2>❌ Order #${order.order_number} Declined.</h2>`);
  } catch (err) {
    console.error("❌ Database error:", err);
    res.send("<h2>❌ Error updating order</h2>");
  } finally {
    client.release();
  }
});

// 📊 Get all orders (for dashboard) - WITH DETAILED LOGGING
app.get("/api/orders", async (req, res) => {
  const client = await pool.connect();
  try {
    const { empId, status } = req.query;
    let whereClause = "";
    const params = [];

    if (empId) {
      whereClause = "WHERE o.emp_id = $1";
      params.push(empId);
    }

    if (status) {
      whereClause += (whereClause ? " AND " : " WHERE ") + `o.status = $${params.length + 1}`;
      params.push(status);
    }

    const ordersQuery = `
      SELECT o.*, 
             COALESCE(
               json_agg(
                 json_build_object(
                   'id', oi.id,
                   'partNumber', oi.part_number,
                   'description', oi.description,
                   'quantity', oi.quantity
                 ) ORDER BY oi.id
               ) FILTER (WHERE oi.id IS NOT NULL),
               '[]'::json
             ) as cart
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      ${whereClause}
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `;

    const result = await client.query(ordersQuery, params);
    console.log(`📦 Found ${result.rows.length} orders in database`);
    if (result.rows.length > 0) {
      console.log("🛠️ Sample row keys:", Object.keys(result.rows[0]));
      console.log("🛠️ Sample row shop value:", result.rows[0].shop);
    }

    // Transform the data to match your frontend format
    const ordersList = result.rows.map(row => {
      const order = {
        id: row.id,
        number: row.order_number,
        date: row.order_date,
        userDetails: {
          name: row.user_name,
          empId: row.emp_id,
          dept: row.department,
          shop: row.shop || "N/A",
          zone: row.zone,
          group: row.user_group,
          date: row.order_date
        },
        cart: Array.isArray(row.cart) ? row.cart.filter(item => item.partNumber) : [],
        deliveredItems: row.delivered_items || [],
        collectionHistory: row.collection_history || [],
        category: row.category,
        status: row.status,
        totalAmount: row.total_amount
      };

      console.log(`   Order ${order.number}: ${order.status}, ${order.cart.length} items, ${order.deliveredItems.length} deliveries, ${order.collectionHistory.length} collections`);
      return order;
    });

    console.log(`✅ Returning ${ordersList.length} orders to dashboard`);
    res.json(ordersList);
  } catch (err) {
    console.error("❌ Database error in /api/orders:", err);
    console.error("Error details:", err.message);
    res.status(500).json({ error: "Failed to fetch orders", details: err.message });
  } finally {
    client.release();
  }
});

// 🧪 Debug endpoint to check orders
app.get("/api/debug/orders", async (req, res) => {
  const client = await pool.connect();

  try {
    const countResult = await client.query('SELECT COUNT(*) FROM orders');
    const ordersResult = await client.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 10');

    // Check if columns exist
    const columnsResult = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'orders'
    `);

    res.json({
      totalOrders: parseInt(countResult.rows[0].count),
      recentOrders: ordersResult.rows,
      columns: columnsResult.rows
    });
  } catch (err) {
    console.error("❌ Database error:", err);
    res.status(500).json({ error: "Failed to fetch debug info" });
  } finally {
    client.release();
  }
});

// =============================================
// 📦 PRODUCTS API - Product Catalog Management
// =============================================

// Create products table if not exists
const initProductsTable = async () => {
  console.log("🚀 Starting initProductsTable...");
  const client = await pool.connect();
  try {
    // Ensure orders table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(100) PRIMARY KEY,
        order_number INTEGER NOT NULL,
        order_date DATE NOT NULL,
        user_name VARCHAR(255),
        emp_id VARCHAR(100),
        department VARCHAR(100),
        shop VARCHAR(100),
        zone VARCHAR(100),
        user_group VARCHAR(50),
        category VARCHAR(255),
        status VARCHAR(50),
        total_amount DECIMAL(15, 2) DEFAULT 0,
        delivered_items JSONB DEFAULT '[]',
        collection_history JSONB DEFAULT '[]',
        approver1_email VARCHAR(255),
        common_approver_email VARCHAR(255),
        requester_email VARCHAR(255),
        escalated BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Ensure order_items table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id VARCHAR(100) REFERENCES orders(id) ON DELETE CASCADE,
        part_number VARCHAR(100),
        description TEXT,
        quantity INTEGER
      )
    `);

    // Ensure orders table has shop column (for safety)
    await client.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS shop VARCHAR(100)`);

    // Update existing null shops
    await client.query(`UPDATE orders SET shop = 'Trim & Chassis - Line 1' WHERE shop IS NULL OR shop = 'N/A'`);

    // Add new columns if they don't exist
    await client.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS approver1_email VARCHAR(255)`);
    await client.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS common_approver_email VARCHAR(255)`);
    await client.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS requester_email VARCHAR(255)`);
    await client.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS escalated BOOLEAN DEFAULT FALSE`);

    console.log("✅ Updated orders table schema");
    await client.query(`ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check`);

    // Recreate products table only if it doesn't exist
    // Note: Removed DROP TABLE to protect data.
    await client.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        category VARCHAR(255) NOT NULL,
        part_number VARCHAR(100) NOT NULL,
        description TEXT,
        location VARCHAR(100),
        min_stock INTEGER DEFAULT 0,
        max_stock INTEGER DEFAULT 0,
        rol INTEGER DEFAULT 0,
        roq INTEGER DEFAULT 0,
        gl_code BIGINT DEFAULT 0,
        cost_center BIGINT DEFAULT 0,
        current_stock INTEGER DEFAULT 0,
        unit_price DECIMAL(15, 2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("✅ Products table ready (with stock and price support)");
  } catch (err) {
    console.error("❌ Error creating products table:", err);
  } finally {
    client.release();
  }
};

// Initialize products table on startup (moved to app.listen)

// 📦 GET all products
app.get("/api/products", async (req, res) => {
  const client = await pool.connect();

  try {
    const result = await client.query(`
      SELECT 
        id,
        category,
        part_number as "partNumber",
        description,
        location,
        min_stock as min,
        max_stock as max,
        rol,
        roq,
        gl_code as "glCode",
        cost_center as "costCenter",
        current_stock as "currentStock",
        unit_price as "unitPrice"
      FROM products
      ORDER BY id ASC
    `);

    console.log(`📦 Fetched ${result.rows.length} products`);
    res.json(result.rows);
  } catch (err) {
    console.error("❌ Error fetching products:", err);
    res.status(500).json({ error: "Failed to fetch products" });
  } finally {
    client.release();
  }
});

// 📦 POST upload products (replaces entire catalog)
app.post("/api/products/upload", async (req, res) => {
  const { products } = req.body;

  if (!products || !Array.isArray(products)) {
    return res.status(400).json({ error: "Products array is required" });
  }

  console.log(`📦 Received ${products.length} products to upload`);

  const client = await pool.connect();

  try {
    // Clear existing products first
    await client.query('DELETE FROM products');
    console.log("🗑️ Cleared existing products");

    // Insert new products
    let insertedCount = 0;
    let skippedCount = 0;

    // Safely convert values to proper types
    const safeNumber = (val) => {
      const num = Number(val);
      return isNaN(num) ? 0 : num;
    };

    const safeString = (val) => {
      return val != null ? String(val).substring(0, 255) : '';
    };

    for (const product of products) {
      if (!product.partNumber) {
        skippedCount++;
        continue;
      }

      try {
        await client.query(`
          INSERT INTO products (
            category, part_number, description, location,
            min_stock, max_stock, rol, roq, gl_code, cost_center,
            current_stock, unit_price
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          safeString(product.category) || 'Uncategorized',
          safeString(product.partNumber),
          safeString(product.description),
          safeString(product.location),
          safeNumber(product.min),
          safeNumber(product.max),
          safeNumber(product.rol),
          safeNumber(product.roq),
          safeNumber(product.glCode),
          safeNumber(product.costCenter),
          safeNumber(product.currentStock || 0),
          safeNumber(product.unitPrice || 0)
        ]);
        insertedCount++;
      } catch (insertErr) {
        console.error(`❌ Error inserting product ${product.partNumber}:`, insertErr.message);
        skippedCount++;
      }
    }

    console.log(`✅ Uploaded ${insertedCount} products to database (${skippedCount} skipped)`);
    res.json({
      success: true,
      message: `Successfully uploaded ${insertedCount} products`,
      count: insertedCount,
      skipped: skippedCount
    });

  } catch (err) {
    console.error("❌ Error uploading products:", err.message);
    console.error("Stack:", err.stack);
    res.status(500).json({ error: "Failed to upload products", details: err.message });
  } finally {
    client.release();
  }
});

// 📊 POST update stock and price from SAP Excel
app.post("/api/products/update-stock", async (req, res) => {
  const { stockUpdates } = req.body;

  if (!stockUpdates || !Array.isArray(stockUpdates)) {
    return res.status(400).json({ error: "Stock updates array is required" });
  }

  console.log(`📊 Received ${stockUpdates.length} stock updates to process`);

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let updatedCount = 0;

    for (const update of stockUpdates) {
      const { partNumber, currentStock, unitPrice } = update;
      if (!partNumber) continue;

      await client.query(`
        UPDATE products 
        SET 
          current_stock = $1,
          unit_price = $2,
          updated_at = CURRENT_TIMESTAMP
        WHERE LOWER(part_number) = LOWER($3)
      `, [Number(currentStock), Number(unitPrice), String(partNumber).trim()]);

      updatedCount++;
    }

    await client.query('COMMIT');

    console.log(`✅ Updated ${updatedCount} products with stock and price data`);
    res.json({
      success: true,
      message: `Successfully updated ${updatedCount} products`,
      count: updatedCount
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error("❌ Error updating stock:", err.message);
    res.status(500).json({ error: "Failed to update stock", details: err.message });
  } finally {
    client.release();
  }
});

// ⏰ Background Escalation Loop (every 5 minutes check)
setInterval(async () => {
  console.log("⏰ Checking for orders to escalate...");
  const client = await pool.connect();
  try {
    // Find orders pending for more than 30 minutes
    const query = `
      SELECT o.*, 
             COALESCE(
               json_agg(
                 json_build_object(
                   'partNumber', oi.part_number,
                   'description', oi.description,
                   'quantity', oi.quantity
                 )
               ) FILTER (WHERE oi.id IS NOT NULL),
               '[]'::json
             ) as cart
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.status = 'Pending (Approver 1)' 
        AND o.escalated = FALSE 
        AND o.created_at < NOW() - INTERVAL '30 minutes'
      GROUP BY o.id
    `;
    const result = await client.query(query);

    for (const row of result.rows) {
      console.log(`🚀 Escalating Order #${row.order_number} to Common Approver`);

      // Update status and escalated flag
      await client.query(
        "UPDATE orders SET status = 'Pending (Common Approver)', escalated = TRUE, updated_at = NOW() WHERE id = $1",
        [row.id]
      );

      // Send email to Common Approver
      const order = {
        id: row.id,
        number: row.order_number,
        date: row.order_date,
        userDetails: {
          name: row.user_name,
          empId: row.emp_id,
          dept: row.department,
          shop: row.shop,
          zone: row.zone,
          group: row.user_group,
          date: row.order_date
        },
        cart: row.cart,
        approverEmail: row.common_approver_email,
        requesterEmail: row.requester_email,
        status: "Pending (Common Approver) - Escalated"
      };

      sendApprovalEmail(order);
    }
  } catch (err) {
    console.error("❌ Escalation error:", err.message);
  } finally {
    client.release();
  }
}, 5 * 60 * 1000); // Check every 5 minutes

// 🟢 Catch-all route to support React Router (Fixes "Cannot GET /..." on refresh)
// 🟢 Catch-all route to support React Router (Regex version to avoid syntax errors)
app.get(/^(?!\/api).+/, (req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

// 🌍 Start server on all network interfaces
app.listen(SERVER_PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on port ${SERVER_PORT}`);
  console.log(`� Network URL: ${BASE_URL}`);
  initProductsTable();
  console.log(`📊 Dashboard:      ${BASE_URL}`);
  console.log(`� API Endpoint:   ${BASE_URL}/api/orders`);
});