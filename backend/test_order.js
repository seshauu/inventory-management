const http = require('http');

const testOrder = {
    userDetails: {
        name: "Test User",
        empId: "TEST001",
        dept: "VPP",
        shop: "Trim & Chassis - Line 1",
        zone: "Trim-A",
        group: "A",
        date: "2026-01-12"
    },
    cart: [
        {
            partNumber: "91000193",
            description: "Test Item",
            quantity: 1
        }
    ],
    category: "Test"
};

const data = JSON.stringify(testOrder);

const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/order',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

const req = http.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => console.log('Response:', body));
});

req.on('error', (e) => console.error('Error:', e));
req.write(data);
req.end();
