import React, { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import * as XLSX from "xlsx";
import "../styles/dashboard.css";
import { useNavigate } from "react-router-dom";
import {
  FaClipboardList, FaClock, FaHourglassHalf, FaCheckCircle, FaTimesCircle,
  FaSearch, FaFileUpload, FaChartBar, FaBox, FaIdCard, FaCog, FaChartLine,
  FaBars, FaTimes, FaRocket, FaCar
} from "react-icons/fa";

export default function ManagerDashboard() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]); // Dynamic products from Excel upload

  const [filterVisible, setFilterVisible] = useState(false);

  const [filterDate, setFilterDate] = useState(() => {
    return localStorage.getItem("filterDate") || "";
  });

  const [filterStatus, setFilterStatus] = useState(() => {
    return localStorage.getItem("filterStatus") || "All";
  });

  const [filterCategory, setFilterCategory] = useState(() => {
    return localStorage.getItem("filterCategory") || "All";
  });

  const [popupOrder, setPopupOrder] = useState(null);
  const [deliveredQuantities, setDeliveredQuantities] = useState({});
  const [initialQuantities, setInitialQuantities] = useState({});
  const [reorderVisible, setReorderVisible] = useState(false);

  const [reorderProducts, setReorderProducts] = useState(() => {
    const saved = localStorage.getItem("reorderProducts");
    return saved ? JSON.parse(saved) : [];
  });

  const [uploadVisible, setUploadVisible] = useState(false);

  const [costData, setCostData] = useState(() => {
    const saved = localStorage.getItem("costData");
    return saved ? JSON.parse(saved) : [];
  });

  const [selectedFileName, setSelectedFileName] = useState(() => {
    return localStorage.getItem("selectedFileName") || "";
  });

  const [cpuPopupVisible, setCpuPopupVisible] = useState(false);

  const [cpuVolume, setCpuVolume] = useState(() => {
    return localStorage.getItem("cpuVolume") || "";
  });

  const [cpuTarget, setCpuTarget] = useState(() => {
    return localStorage.getItem("cpuTarget") || "";
  });

  // Zone-wise CPU data
  const [zoneWiseCpuData, setZoneWiseCpuData] = useState(() => {
    const saved = localStorage.getItem("zoneWiseCpuData");
    return saved ? JSON.parse(saved) : {};
  });

  const [currentZoneForCpu, setCurrentZoneForCpu] = useState(null);

  const [rfidInput, setRfidInput] = useState("");
  const [waitingForRfid, setWaitingForRfid] = useState(null);

  const [rfidData, setRfidData] = useState(() => {
    const saved = localStorage.getItem("rfidData");
    return saved ? JSON.parse(saved) : [];
  });

  const [rfidUploadVisible, setRfidUploadVisible] = useState(false);
  const [rfidFileName, setRfidFileName] = useState(() => {
    return localStorage.getItem("rfidFileName") || "";
  });

  const [showZoneGraphs, setShowZoneGraphs] = useState(false);
  const [showButtons, setShowButtons] = useState(false);

  // Product Excel Upload state
  const [productExcelUploadVisible, setProductExcelUploadVisible] = useState(false);
  const [productExcelFileName, setProductExcelFileName] = useState(() => {
    return localStorage.getItem("productExcelFileName") || "";
  });
  const [productExcelData, setProductExcelData] = useState(() => {
    const saved = localStorage.getItem("productExcelData");
    return saved ? JSON.parse(saved) : [];
  });

  const [selectedZoneLine, setSelectedZoneLine] = useState("Line 1");

  const navigate = useNavigate();

  // Helper function to format date
  const formatDate = (dateStr) => {
    if (!dateStr) return "N/A";
    const date = new Date(dateStr);
    if (isNaN(date)) return "N/A";
    return date.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  // Save filter states to localStorage
  useEffect(() => {
    localStorage.setItem("filterDate", filterDate);
  }, [filterDate]);

  useEffect(() => {
    localStorage.setItem("filterStatus", filterStatus);
  }, [filterStatus]);

  useEffect(() => {
    localStorage.setItem("filterCategory", filterCategory);
  }, [filterCategory]);

  useEffect(() => {
    localStorage.setItem("selectedFileName", selectedFileName);
  }, [selectedFileName]);

  useEffect(() => {
    if (cpuVolume !== "") {
      localStorage.setItem("cpuVolume", cpuVolume);
    }
  }, [cpuVolume]);

  useEffect(() => {
    if (cpuTarget !== "") {
      localStorage.setItem("cpuTarget", cpuTarget);
    }
  }, [cpuTarget]);

  useEffect(() => {
    localStorage.setItem("rfidData", JSON.stringify(rfidData));
  }, [rfidData]);

  useEffect(() => {
    localStorage.setItem("rfidFileName", rfidFileName);
  }, [rfidFileName]);

  useEffect(() => {
    localStorage.setItem("zoneWiseCpuData", JSON.stringify(zoneWiseCpuData));
  }, [zoneWiseCpuData]);

  // Save Product Excel filename to localStorage (for display only)
  useEffect(() => {
    localStorage.setItem("productExcelFileName", productExcelFileName);
  }, [productExcelFileName]);

  // Note: productExcelData is now stored in PostgreSQL database, not localStorage

  // Load products from backend API on mount
  useEffect(() => {
    const loadProducts = async () => {
      try {
        const response = await fetch("/api/products");
        if (response.ok) {
          const productsData = await response.json();
          setProducts(productsData);
          console.log("📦 Products loaded from database:", productsData.length, "items");
        } else {
          throw new Error("API not available");
        }
      } catch (apiErr) {
        // Fallback to localStorage
        const savedProducts = localStorage.getItem("uploadedProducts");
        if (savedProducts) {
          try {
            setProducts(JSON.parse(savedProducts));
            console.log("📦 Products loaded from localStorage:", JSON.parse(savedProducts).length, "items");
          } catch (err) {
            console.error("Error loading products:", err);
          }
        }
      }
    };

    loadProducts();

    // Listen for product updates
    const handleProductsUpdate = () => {
      loadProducts();
    };

    window.addEventListener('productsUpdated', handleProductsUpdate);
    window.addEventListener('stockUpdated', handleProductsUpdate);
    return () => {
      window.removeEventListener('productsUpdated', handleProductsUpdate);
      window.removeEventListener('stockUpdated', handleProductsUpdate);
    };
  }, []);

  // Fetch orders from backend
  const fetchOrdersFromBackend = async () => {
    try {
      const res = await fetch("/api/orders");
      if (res.ok) {
        const backendOrders = await res.json();
        // Filter to only show Approved, Partial, or Delivered orders in Manager Dashboard
        const approvedOrders = backendOrders.filter(o =>
          o.status === "Approved" || o.status === "Partial" || o.status === "Delivered"
        );
        console.log("📦 Approved orders for dashboard:", approvedOrders.length);
        setOrders(approvedOrders);
      }
    } catch (err) {
      console.log("❌ Backend not available, no orders loaded");
      setOrders([]);
    }
  };

  // Initial fetch of orders
  useEffect(() => {
    fetchOrdersFromBackend();
  }, []);

  // RFID Scanner listener
  useEffect(() => {
    const handleKeyPress = async (e) => {
      if (!waitingForRfid) return;

      if (e.key === "Enter") {
        if (rfidInput.trim()) {
          console.log("📡 RFID Scanned:", rfidInput.trim());

          const rfidMatch = rfidData.find(
            (item) => item.cardNumber && item.cardNumber.toString().trim() === rfidInput.trim()
          );

          const displayText = rfidMatch && rfidMatch.idNumber && rfidMatch.name
            ? `${rfidMatch.idNumber} - ${rfidMatch.name}`
            : rfidInput.trim();

          const order = orders.find(o => o.id === waitingForRfid);
          const collectionType = order?.status === "Partial" ? "Partial" : "Full";

          try {
            // Save to database
            const response = await fetch(`/api/order/${waitingForRfid}/collection`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                collectedBy: displayText,
                collectionType: collectionType
              })
            });

            if (!response.ok) {
              throw new Error('Failed to save collection');
            }

            console.log(`✅ Collection saved to database for order ${waitingForRfid}`);

            // Refresh orders from backend to get updated collection history
            await fetchOrdersFromBackend();

          } catch (err) {
            console.error("❌ Error saving collection:", err);
            alert("Failed to save collection data. Please try again.");
          }

          setWaitingForRfid(null);
          setRfidInput("");
        }
      } else if (e.key.length === 1) {
        setRfidInput(prev => prev + e.key);
      }
    };

    if (waitingForRfid) {
      window.addEventListener("keypress", handleKeyPress);
      return () => window.removeEventListener("keypress", handleKeyPress);
    }
  }, [waitingForRfid, rfidInput, rfidData, orders]);

  const getCategoryForPartNumber = (partNumber) => {
    const product = products.find(
      (p) => p.partNumber.trim().toLowerCase() === partNumber.trim().toLowerCase()
    );
    return product ? product.category : "N/A";
  };

  const openPopup = (order) => {
    const initialSums = {};
    order.cart.forEach((item) => {
      const uniqueKey = `${item.partNumber}_${item.id}`;
      const alreadyDelivered = (order.deliveredItems || [])
        .filter(di => di.partNumber === item.partNumber && di.id === item.id)
        .reduce((sum, di) => sum + (di.deliveredQty || 0), 0);
      initialSums[uniqueKey] = alreadyDelivered;
    });
    setInitialQuantities(initialSums);
    setDeliveredQuantities(initialSums);
    setPopupOrder(order);
  };

  const updateStatus = async (id, reject = false) => {
    console.log("🔄 Updating order status:", id, reject ? "Reject" : "Approve");

    try {
      if (reject) {
        // Use existing decline endpoint
        const response = await fetch(`/api/order/${id}/decline`);
        if (!response.ok) {
          throw new Error('Failed to decline order');
        }
        console.log(`❌ Order ${id} declined`);

        // Refresh orders from backend
        await fetchOrdersFromBackend();
      } else {
        // For approval with delivery
        const order = orders.find(o => o.id === id);
        if (!order) {
          console.error("❌ Order not found for approval");
          return;
        }

        // Prepare delivered items data (calculate DELTA from initial)
        const newDeliveredItemsBatch = order.cart.map((item) => {
          const uniqueKey = `${item.partNumber}_${item.id}`;
          const currentTotal = deliveredQuantities[uniqueKey] || 0;
          const initialTotal = initialQuantities[uniqueKey] || 0;
          const delta = currentTotal - initialTotal;

          return {
            partNumber: item.partNumber,
            description: item.description,
            requestedQty: item.quantity,
            deliveredQty: delta,
            id: item.id
          };
        }).filter(batchItem => batchItem.deliveredQty > 0);

        if (newDeliveredItemsBatch.length === 0) {
          alert("Please increase the quantity to confirm delivery.");
          return;
        }

        // Calculate total delivery progress
        const allItemsMetDesiredTotal = order.cart.every(item => {
          const currentTotal = deliveredQuantities[`${item.partNumber}_${item.id}`] || 0;
          return currentTotal >= item.quantity;
        });

        const status = allItemsMetDesiredTotal ? "Delivered" : "Partial";

        // Save delivery to database
        const deliveryResponse = await fetch(`/api/order/${id}/deliver`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            deliveredItems: newDeliveredItemsBatch,
            status: status
          })
        });

        if (!deliveryResponse.ok) {
          throw new Error('Failed to save delivery');
        }

        console.log(`✅ Order ${id} delivery saved with status: ${status}`);

        // Update stock locally
        updateStockLocally(order, deliveredQuantities);

        // Refresh orders from backend
        await fetchOrdersFromBackend();
      }

    } catch (err) {
      console.error("❌ Error updating order status:", err);
      alert("Failed to update order status. Please try again.");
    } finally {
      setPopupOrder(null);
      setDeliveredQuantities({});
    }
  };

  // Helper function to update stock in localStorage
  const updateStockLocally = (order, deliveredQuantities) => {
    try {
      const stockRaw = localStorage.getItem("savedStockData");
      let stockData = stockRaw ? JSON.parse(stockRaw) : [];

      if (order && order.cart) {
        console.log("📦 Updating stock for delivered items");

        order.cart.forEach((item) => {
          const uniqueKey = `${item.partNumber}_${item.id}`;
          const deliveredQty = deliveredQuantities[uniqueKey] || 0;

          if (!item.partNumber || deliveredQty <= 0) return;

          const index = stockData.findIndex(
            (s) => s.partNumber.toLowerCase() === item.partNumber.toLowerCase()
          );

          if (index !== -1) {
            const previousStock = stockData[index].currentStock;
            stockData[index].currentStock = Math.max(
              0,
              stockData[index].currentStock - deliveredQty
            );
            console.log(`📉 ${item.partNumber}: ${previousStock} → ${stockData[index].currentStock} (delivered: ${deliveredQty})`);
          }
        });

        localStorage.setItem("savedStockData", JSON.stringify(stockData));
        console.log("✅ Stock updated successfully after delivery");
        window.dispatchEvent(new Event('stockUpdated'));
      }
    } catch (err) {
      console.error("❌ Error updating stock:", err);
    }
  };

  const handleExcelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log("📂 Uploading Excel file:", file.name);
    setSelectedFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(sheet);

        console.log("📊 Excel data parsed, rows:", jsonData.length);

        localStorage.setItem("uploadedExcel", JSON.stringify(jsonData));

        // Create a lookup for products by description for faster matching
        const productLookupByDesc = {};
        products.forEach(p => {
          if (p.description) {
            productLookupByDesc[p.description.trim().toLowerCase()] = p;
          }
        });

        // Consolidate matching logic: Match by Description
        const matched = [];
        const stockDataForPage = [];

        jsonData.forEach((row) => {
          const excelDesc = (row["Material Description"] || row["Material description"] || row["Description"] || "").toString().trim();
          if (!excelDesc) return;

          const product = productLookupByDesc[excelDesc.toLowerCase()];
          if (!product) return;

          const unrestricted = Number(
            row["Unrestricted"] ||
            row["unrestricted"] ||
            row["Unrestricted Stock"] ||
            row["Unrestricted Qty"] ||
            0
          );

          const valueUnrestricted = Number(row["Value Unrestricted"] || 0);
          const costPerUnit = unrestricted > 0 ? valueUnrestricted / unrestricted : 0;

          // For costData (used in graphs)
          matched.push({
            partNumber: product.partNumber,
            costPerUnit,
            unrestricted
          });

          // For savedStockData (used in Stock Management page)
          stockDataForPage.push({
            partNumber: product.partNumber,
            productName: product.description,
            currentStock: unrestricted
          });
        });

        console.log("✅ Matched products by description:", matched.length);

        // Persist costData (crucial for graph persistence)
        setCostData(matched);
        localStorage.setItem("costData", JSON.stringify(matched));

        // Persist stock data for Stock page
        console.log("✅ Stock data processed:", stockDataForPage.length, "items");
        localStorage.setItem("savedStockData", JSON.stringify(stockDataForPage));

        // 🚀 Sync stock with backend database
        const syncStockWithBackend = async () => {
          try {
            const stockUpdates = matched.map(m => ({
              partNumber: m.partNumber,
              currentStock: m.unrestricted,
              unitPrice: m.costPerUnit
            }));

            if (stockUpdates.length > 0) {
              const res = await fetch("/api/products/update-stock", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ stockUpdates })
              });
              if (res.ok) {
                console.log("✅ Stock synced with database");
              }
            }
          } catch (err) {
            console.error("❌ Failed to sync stock with backend:", err);
          }
        };

        syncStockWithBackend();

        window.dispatchEvent(new Event('stockUpdated'));

        const reorderItems = [];
        matched.forEach((excelItem) => {
          const product = products.find(
            (p) => p.partNumber === excelItem.partNumber
          );

          if (product) {
            // Priority: product.rol -> product.min -> 0
            const reorderThreshold = product.rol !== undefined && product.rol !== 0 ? product.rol : (product.min || 0);
            const currentStock = excelItem.unrestricted;

            if (currentStock <= reorderThreshold) {
              reorderItems.push({
                partNumber: product.partNumber,
                description: product.description,
                currentStock: currentStock,
                min: product.min || 0,
                max: product.max || 0,
                rol: product.rol || reorderThreshold,
                roq: product.roq || (product.max > currentStock ? product.max - currentStock : 0),
                location: product.location,
                category: product.category,
                glCode: product.glCode,
                costCenter: product.costCenter
              });
            }
          }
        });

        console.log("⚠️ Products below reorder level:", reorderItems.length);
        setReorderProducts(reorderItems);

        // Save reorder products to localStorage for persistence
        localStorage.setItem("reorderProducts", JSON.stringify(reorderItems));

        if (reorderItems.length > 0) {
          alert(`✅ Excel uploaded successfully!\n⚠️ ${reorderItems.length} products are at or below reorder level!`);
        } else {
          alert(`✅ Excel uploaded successfully!\n✅ All products are above reorder level.`);
        }

      } catch (err) {
        console.error("Error reading Excel file:", err);
        alert("Error reading Excel file. Please check the file format.");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleRfidExcelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log("📂 Uploading RFID Excel file:", file.name);
    setRfidFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(sheet);

        console.log("📊 RFID Excel data parsed, rows:", jsonData.length);

        const processedData = jsonData.map((row) => {
          const cardNumber = row["Card Number"] || row["Card"] || row["RFID"] || row["RFID Number"] || "";
          const idNumber = row["ID Number"] || row["ID"] || row["Employee ID"] || row["EmpID"] || "";
          const name = row["Name"] || row["Employee Name"] || row["Employee"] || "";

          return {
            cardNumber: cardNumber.toString().trim(),
            idNumber: idNumber.toString().trim(),
            name: name.toString().trim()
          };
        }).filter(item => item.cardNumber && item.idNumber && item.name);

        console.log("✅ RFID data processed:", processedData.length, "entries");
        setRfidData(processedData);

        alert(`✅ RFID data uploaded successfully!\n📊 ${processedData.length} entries loaded.`);
        setRfidUploadVisible(false);

      } catch (err) {
        console.error("Error reading RFID Excel file:", err);
        alert("Error reading RFID Excel file. Please check the file format.\nExpected columns: 'Card Number', 'ID Number', and 'Name'");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Handle Product Excel Upload - This replaces products.js as the product catalog source
  const handleProductExcelUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log("📦 Uploading Product Excel file:", file.name);
    setProductExcelFileName(file.name);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(sheet);

        console.log("📊 Product Excel data parsed, rows:", jsonData.length);

        // Log column names from first row for debugging
        if (jsonData.length > 0) {
          console.log("📋 Excel columns found:", Object.keys(jsonData[0]));
        }

        // Helper function to find column value - check exact matches first, then partial
        const getColumnValue = (row, ...patterns) => {
          const keys = Object.keys(row);
          // First try exact match (case-insensitive)
          for (const pattern of patterns) {
            for (const key of keys) {
              if (key.toLowerCase().trim() === pattern.toLowerCase()) {
                return row[key];
              }
            }
          }
          // Then try partial match
          for (const key of keys) {
            const lowerKey = key.toLowerCase().trim();
            for (const pattern of patterns) {
              if (lowerKey.includes(pattern.toLowerCase())) {
                return row[key];
              }
            }
          }
          return null;
        };

        // Parse Excel columns - use flexible matching
        const parsedProductData = jsonData.map((row, index) => {
          // Get part number - prioritize 'Material Number' column
          const partNumberRaw = getColumnValue(row, "material number", "part number", "partnumber", "part", "material", "sku");
          const partNumber = partNumberRaw ? partNumberRaw.toString().trim() : "";

          // Get description - prioritize 'Material Name'
          const descRaw = getColumnValue(row, "material name", "product name", "description", "desc", "name");
          const description = descRaw ? descRaw.toString().trim() : "";

          // Get category
          const catRaw = getColumnValue(row, "category", "type", "cat");
          const category = catRaw ? catRaw.toString().trim() : "Fixed Cost - Material";

          // Get location
          const locRaw = getColumnValue(row, "location", "loc", "bin", "shelf");
          const location = locRaw ? locRaw.toString().trim() : "";

          // Get numeric fields
          const min = Number(getColumnValue(row, "min") || 0);
          const max = Number(getColumnValue(row, "max") || 0);
          const rol = Number(getColumnValue(row, "rol", "reorder level") || 0);
          const roq = Number(getColumnValue(row, "roq", "reorder qty", "reorder quantity") || 0);
          const glCode = Number(getColumnValue(row, "gl code", "gl", "glcode") || 0);
          const costCenter = Number(getColumnValue(row, "cost center", "costcenter", "cc") || 0);

          return {
            id: index + 1,
            category,
            partNumber,
            description,
            location,
            min,
            max,
            rol,
            roq,
            glCode,
            costCenter
          };
        }).filter(item => {
          // Filter out empty rows and rows without valid part numbers
          if (!item.partNumber || item.partNumber === "") return false;
          // Filter out rows where part number looks like a header or S.No
          if (item.partNumber.toLowerCase().includes("s.no") ||
            item.partNumber.toLowerCase().includes("material number") ||
            item.partNumber.toLowerCase().includes("part number")) return false;
          return true;
        });

        console.log(`✅ Parsed product catalog: ${parsedProductData.length} items`);

        const finalProductData = parsedProductData;

        if (parsedProductData.length === 0) {
          alert(
            "⚠️ No products could be parsed from the Excel file.\n\n" +
            "Please ensure your Excel has columns like:\n" +
            "• Part Number (or Material, SKU, Code)\n" +
            "• Description (or Name, Product)\n" +
            "• Category (optional)\n\n" +
            "Check console for detected column names."
          );
          return;
        }

        // Send products to backend API
        try {
          const response = await fetch("/api/products/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ products: finalProductData })
          });

          const result = await response.json();

          if (response.ok && result.success) {
            console.log("✅ Products saved to database:", result.count);

            // Update local state
            setProducts(finalProductData);
            setProductExcelData(finalProductData);

            // Trigger update event for other components
            window.dispatchEvent(new Event('productsUpdated'));

            alert(
              `✅ Product catalog uploaded successfully!\n` +
              `📦 ${result.count} products saved to database.\n\n` +
              `Now upload the Stock Excel (SAP data) to set stock quantities.`
            );
          } else {
            throw new Error(result.error || "Upload failed");
          }
        } catch (apiErr) {
          console.error("❌ API Error:", apiErr);

          // Fallback to localStorage if backend fails
          localStorage.setItem("uploadedProducts", JSON.stringify(finalProductData));
          setProducts(finalProductData);
          setProductExcelData(finalProductData);
          window.dispatchEvent(new Event('productsUpdated'));

          alert(
            `⚠️ Backend not available. Products saved locally.\n` +
            `📦 ${finalProductData.length} products loaded.\n\n` +
            `For permanent storage, ensure backend server is running.`
          );
        }

        setProductExcelUploadVisible(false);

      } catch (err) {
        console.error("Error reading Product Excel file:", err);
        alert(
          "Error reading Product Excel file. Please check the file format.\n\n" +
          "Expected columns:\n" +
          "• Part Number/Material (required)\n" +
          "• Description/Name (required)\n" +
          "• Category (optional)\n" +
          "• Location, Min, Max, ROL, ROQ, GL Code, Cost Center (optional)"
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const totalOrders = orders.length;
  const pending = orders.filter((o) => o.status === "Approved").length; // Manager sees "Approved" as pending delivery
  const delivered = orders.filter((o) => o.status === "Delivered").length;
  const rejected = orders.filter((o) => o.status === "Rejected").length;
  const partial = orders.filter((o) => o.status === "Partial").length;

  const monthlyData = Object.values(
    orders.reduce((acc, o) => {
      const dateStr = o.date || o.userDetails?.date || o.userDetails?.orderDate;
      const d = dateStr ? new Date(dateStr) : null;
      const month = d && !isNaN(d)
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
        : "Unknown";
      if (!acc[month]) acc[month] = { month, amount: 0, count: 0 };
      acc[month].amount += o.totalAmount || 0;
      acc[month].count += 1;
      return acc;
    }, {})
  ).sort((a, b) => {
    if (a.month === "Unknown") return 1;
    if (b.month === "Unknown") return -1;
    return new Date(a.month) - new Date(b.month);
  });

  const zoneData = Object.values(
    orders.reduce((acc, o) => {
      const zone = o.userDetails?.zone || "Unknown";
      const shop = o.userDetails?.shop || "";
      if (!acc[zone]) acc[zone] = { zone, "Line 1": 0, "Line 2": 0 };

      if (shop.includes("Line 1")) {
        acc[zone]["Line 1"] += 1;
      } else if (shop.includes("Line 2")) {
        acc[zone]["Line 2"] += 1;
      } else {
        // Default to Line 1 if not specified or "N/A" (as per previous migration logic)
        acc[zone]["Line 1"] += 1;
      }
      return acc;
    }, {})
  );

  // Function to get monthly cost for a specific shop
  const getShopMonthlyCost = (shopFilter) => {
    return Object.values(
      orders.reduce((acc, o) => {
        // Filter by shop if shopFilter is provided
        if (shopFilter && (o.userDetails?.shop || "Unknown") !== shopFilter) {
          return acc;
        }

        const dateStr = o.date || o.userDetails?.date || o.userDetails?.orderDate;
        const d = dateStr ? new Date(dateStr) : null;
        const month = d && !isNaN(d)
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
          : "Unknown";

        if (!acc[month])
          acc[month] = {
            month,
            totalAmount: 0,
            cpu: 0,
            cpuTarget: 0,
            "Fixed Cost - Material": 0,
            "Variable Cost - Labour": 0,
            "PPE's (Personal Protective Equipments)": 0,
          };

        if (o.cart && o.cart.length > 0 && costData.length > 0) {
          o.cart.forEach((item) => {
            const match = costData.find((c) => c.partNumber === item.partNumber);
            if (match) {
              const productInfo = products.find(
                (p) => p.partNumber === item.partNumber
              );
              if (productInfo) {
                if (productInfo.category.includes("Material")) {
                  acc[month]["Fixed Cost - Material"] +=
                    item.quantity * match.costPerUnit;
                } else if (productInfo.category.includes("Labour")) {
                  acc[month]["Variable Cost - Labour"] +=
                    item.quantity * match.costPerUnit;
                } else {
                  acc[month]["PPE's (Personal Protective Equipments)"] +=
                    item.quantity * match.costPerUnit;
                }
                acc[month].totalAmount += item.quantity * match.costPerUnit;
              }
            }
          });
        }

        // Use global CPU volume/target for now (as requested by user specifically for shop reflection)
        if (cpuVolume) acc[month].cpu = cpuVolume > 0 ? acc[month].totalAmount / cpuVolume : 0;
        if (cpuTarget) acc[month].cpuTarget = Number(cpuTarget);

        return acc;
      }, {})
    ).sort((a, b) => {
      if (a.month === "Unknown") return 1;
      if (b.month === "Unknown") return -1;
      return new Date(a.month) - new Date(b.month);
    });
  };

  const line1MonthlyCost = getShopMonthlyCost("Trim & Chassis - Line 1");
  const line2MonthlyCost = getShopMonthlyCost("Trim & Chassis - Line 2");

  // Get all unique zones
  const allZones = [...new Set(orders.map(o => o.userDetails?.zone || "Unknown"))].filter(z => z !== "Unknown").sort();

  // Generate zone-wise monthly cost data
  const getZoneMonthlyCost = (zone, lineFilter) => {
    const zoneOrders = orders.filter(o => {
      const isZone = (o.userDetails?.zone || "Unknown") === zone;
      const isLine = lineFilter ? (o.userDetails?.shop || "").includes(lineFilter) : true;
      return isZone && isLine;
    });

    return Object.values(
      zoneOrders.reduce((acc, o) => {
        const dateStr = o.date || o.userDetails?.date || o.userDetails?.orderDate;
        const d = dateStr ? new Date(dateStr) : null;
        const month = d && !isNaN(d)
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
          : "Unknown";

        if (!acc[month])
          acc[month] = {
            month,
            zone,
            totalAmount: 0,
            cpu: 0,
            cpuTarget: 0,
            "Fixed Cost - Material": 0,
            "Variable Cost - Labour": 0,
            "PPE's (Personal Protective Equipments)": 0,
          };

        if (o.cart && o.cart.length > 0 && costData.length > 0) {
          o.cart.forEach((item) => {
            const match = costData.find((c) => c.partNumber === item.partNumber);
            if (match) {
              const productInfo = products.find(
                (p) => p.partNumber === item.partNumber
              );
              if (productInfo) {
                if (productInfo.category.includes("Material")) {
                  acc[month]["Fixed Cost - Material"] +=
                    item.quantity * match.costPerUnit;
                } else if (productInfo.category.includes("Labour")) {
                  acc[month]["Variable Cost - Labour"] +=
                    item.quantity * match.costPerUnit;
                } else {
                  acc[month]["PPE's (Personal Protective Equipments)"] +=
                    item.quantity * match.costPerUnit;
                }
                acc[month].totalAmount += item.quantity * match.costPerUnit;
              }
            }
          });
        }

        const zoneConfig = zoneWiseCpuData[zone] || {};
        if (zoneConfig.volume) acc[month].cpu = zoneConfig.volume > 0 ? acc[month].totalAmount / zoneConfig.volume : 0;
        if (zoneConfig.target) acc[month].cpuTarget = Number(zoneConfig.target);

        return acc;
      }, {})
    ).sort((a, b) => {
      if (a.month === "Unknown") return 1;
      if (b.month === "Unknown") return -1;
      return new Date(a.month) - new Date(b.month);
    });
  };

  const allCategories = [...new Set(
    orders.flatMap(o =>
      o.cart.map(item => getCategoryForPartNumber(item.partNumber))
    )
  )].filter(cat => cat !== "N/A").sort();

  const filteredOrders = orders.filter((o) => {
    const orderDate = o.date || o.userDetails?.date || o.userDetails?.orderDate;
    const formattedOrderDate = formatDate(orderDate);
    const formattedFilterDate = formatDate(filterDate);
    const dateMatch = filterDate ? formattedOrderDate === formattedFilterDate : true;
    const statusMatch = filterStatus === "All" ? true : o.status === filterStatus;

    const categoryMatch = filterCategory === "All" ? true :
      o.cart.some(item => getCategoryForPartNumber(item.partNumber) === filterCategory);

    return dateMatch && statusMatch && categoryMatch;
  });

  const downloadFilteredExcel = () => {
    if (!filteredOrders.length) {
      alert("No data to export!");
      return;
    }

    const exportData = filteredOrders.flatMap((o) =>
      o.cart.map((i) => {
        const productInfo = products.find((p) => p.partNumber === i.partNumber);

        // Get issued quantity from deliveredItems
        let issuedQty = 0;
        if (o.deliveredItems && o.deliveredItems.length > 0) {
          const deliveredItem = o.deliveredItems.find(
            (di) => di.partNumber === i.partNumber && di.id === i.id
          );
          if (deliveredItem) {
            issuedQty = deliveredItem.deliveredQty || 0;
          }
        }

        // Get collection history
        const collectionInfo = (o.collectionHistory || [])
          .map(entry => `${entry.type}: ${entry.collectedBy} (${entry.timestamp})`)
          .join(" | ") || "N/A";

        return {
          Employee: o.userDetails?.name || "N/A",
          EmpID: o.userDetails?.empId || "N/A",
          Department: o.userDetails?.dept || "N/A",
          Shop: o.userDetails?.shop || "N/A",
          Zone: o.userDetails?.zone || "N/A",
          Date: formatDate(o.date || o.userDetails?.date || o.userDetails?.orderDate),
          Category: getCategoryForPartNumber(i.partNumber),
          PartNumber: i.partNumber,
          Description: i.description,
          Quantity: i.quantity,
          IssuedQuantity: issuedQty,
          Location: productInfo ? productInfo.location : "N/A",
          GLCode: productInfo ? productInfo.glCode : "N/A",
          CostCenter: productInfo ? productInfo.costCenter : "N/A",
          Status: o.status,
          CollectionHistory: collectionInfo,
        };
      })
    );

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Filtered Orders");
    XLSX.writeFile(workbook, "FilteredOrders.xlsx");
  };

  const hasFullCollection = (orderId) => {
    const order = orders.find(o => o.id === orderId);
    const history = order?.collectionHistory;
    if (!history || history.length === 0) return false;
    return history.some(entry => entry.type === "Full");
  };

  if (showZoneGraphs) {
    return (
      <div className="dashboard">
        <div className="renault-logo-top">
          <img src="/renault-group-logo.png" alt="Renault" />
        </div>
        <div className="renault-logo-bg"></div>

        <div style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          marginBottom: "30px",
          padding: "20px",
          position: "relative"
        }}>
          <div style={{ textAlign: "center" }}>
            <h1 style={{ margin: 0, fontSize: "2.2rem" }}>📊 Zone-Wise Monthly Cost Graphs</h1>

            <div className="line-toggle-container" style={{ marginTop: "15px" }}>
              <div
                className={`line-toggle-switch ${selectedZoneLine === 'Line 1' ? 'line-1' : 'line-2'}`}
                onClick={() => setSelectedZoneLine(prev => prev === "Line 1" ? "Line 2" : "Line 1")}
              >
                <div className="line-toggle-slider"></div>
                <div className="line-toggle-labels">
                  <span className="line-toggle-label l1">Line 1</span>
                  <span className="line-toggle-label l2">Line 2</span>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => setShowZoneGraphs(false)}
            style={{
              position: "absolute",
              top: "20px",
              right: "40px",
              padding: "12px 24px",
              backgroundColor: "#dc3545",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              fontWeight: "bold",
              fontSize: "1rem",
              boxShadow: "0 4px 10px rgba(0,0,0,0.15)",
              transition: "transform 0.2s ease"
            }}
            onMouseEnter={(e) => e.target.style.transform = "scale(1.05)"}
            onMouseLeave={(e) => e.target.style.transform = "scale(1)"}
          >
            ← Back to Dashboard
          </button>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "30px",
          padding: "20px"
        }}>
          {allZones.map((zone, idx) => {
            const zoneData = getZoneMonthlyCost(zone, selectedZoneLine);

            // Only render if data exists for this zone and line
            const hasData = zoneData.length > 0 && zoneData.some(d => d.totalAmount > 0);
            if (!hasData) return null;

            const zoneConfig = zoneWiseCpuData[zone] || {};

            return (
              <div key={idx} style={{
                border: "2px solid #ddd",
                borderRadius: "10px",
                padding: "15px",
                backgroundColor: "#fff",
                boxShadow: "0 4px 6px rgba(0,0,0,0.1)"
              }}>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "10px"
                }}>
                  <h3 style={{ margin: 0, color: "#333" }}>{zone}</h3>
                  <button
                    onClick={() => setCurrentZoneForCpu(zone)}
                    style={{
                      padding: "5px 10px",
                      backgroundColor: "#007bff",
                      color: "#fff",
                      border: "none",
                      borderRadius: "5px",
                      cursor: "pointer",
                      fontSize: "13px",
                      fontWeight: "bold"
                    }}
                  >
                    ⚙ Set CPU
                  </button>
                </div>

                {zoneConfig.volume && (
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "5px" }}>
                    Volume: <strong>{zoneConfig.volume}</strong> | Target: <strong>{zoneConfig.target}</strong>
                  </div>
                )}

                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={zoneData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" style={{ fontSize: "10px" }} />
                    <YAxis style={{ fontSize: "10px" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "13px" }} />
                    <Bar dataKey="Fixed Cost - Material" stackId="a" fill="#8884d8" />
                    <Bar dataKey="Variable Cost - Labour" stackId="a" fill="#82ca9d" />
                    <Bar
                      dataKey="PPE's (Personal Protective Equipments)"
                      stackId="a"
                      fill="#ffc658"
                    />
                    {zoneConfig.volume && <Bar dataKey="cpu" fill="#ff4d4f" />}
                    {zoneConfig.target && (
                      <Line
                        type="monotone"
                        dataKey="cpuTarget"
                        stroke="#000"
                        strokeDasharray="5 5"
                        dot={false}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            );
          })}
        </div>

        {/* Zone-specific CPU popup */}
        {currentZoneForCpu && (
          <div className="popup-overlay" onClick={() => setCurrentZoneForCpu(null)}>
            <div className="popup" onClick={(e) => e.stopPropagation()}>
              <h3>⚙ CPU Volume & Target for {currentZoneForCpu}</h3>
              <label>Volume:</label>
              <input
                type="number"
                value={zoneWiseCpuData[currentZoneForCpu]?.volume || ""}
                onChange={(e) => {
                  const newData = { ...zoneWiseCpuData };
                  if (!newData[currentZoneForCpu]) newData[currentZoneForCpu] = {};
                  newData[currentZoneForCpu].volume = e.target.value;
                  setZoneWiseCpuData(newData);
                }}
              />
              <label>Target:</label>
              <input
                type="number"
                value={zoneWiseCpuData[currentZoneForCpu]?.target || ""}
                onChange={(e) => {
                  const newData = { ...zoneWiseCpuData };
                  if (!newData[currentZoneForCpu]) newData[currentZoneForCpu] = {};
                  newData[currentZoneForCpu].target = e.target.value;
                  setZoneWiseCpuData(newData);
                }}
              />
              <div className="filter-actions">
                <button onClick={() => setCurrentZoneForCpu(null)}>Apply</button>
                <button onClick={() => setCurrentZoneForCpu(null)}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="renault-logo-top">
        <img src="/renault-group-logo.png" alt="Renault" />
      </div>
      <div className="renault-logo-bg"></div>

      <h1><FaCar style={{ marginRight: "10px" }} /> Trim & Chassis dashboard</h1>

      <div className="summary-cards">
        <div className="summary-card total">
          <FaClipboardList style={{ marginRight: "10px", fontSize: "1.5rem" }} />
          Total Orders: {totalOrders}
        </div>
        <div className="summary-card pending">
          <FaClock style={{ marginRight: "10px", fontSize: "1.5rem" }} />
          Pending: {pending}
        </div>
        <div className="summary-card partial">
          <FaHourglassHalf style={{ marginRight: "10px", fontSize: "1.5rem" }} />
          Partial: {partial}
        </div>
        <div className="summary-card approved">
          <FaCheckCircle style={{ marginRight: "10px", fontSize: "1.5rem" }} />
          Delivered: {delivered}
        </div>
        <div className="summary-card rejected">
          <FaTimesCircle style={{ marginRight: "10px", fontSize: "1.5rem" }} />
          Rejected: {rejected}
        </div>
      </div>

      <button
        onClick={() => setShowButtons(!showButtons)}
        style={{
          position: "fixed",
          top: "120px",
          right: "60px",
          backgroundColor: showButtons ? "#fff" : "#000",
          color: showButtons ? "#000" : "#fff",
          border: showButtons ? "2px solid #000" : "2px solid #fff",
          padding: "12px",
          borderRadius: "50%",
          cursor: "pointer",
          fontSize: "20px",
          fontWeight: "bold",
          boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
          zIndex: 1000,
          transition: "all 0.3s ease",
          transform: showButtons ? "rotate(180deg)" : "rotate(0deg)",
          width: "50px",
          height: "50px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
        onMouseEnter={(e) => e.target.style.transform = showButtons ? "rotate(180deg) scale(1.1)" : "scale(1.1)"}
        onMouseLeave={(e) => e.target.style.transform = showButtons ? "rotate(180deg)" : "rotate(0deg)"}
      >
        {showButtons ? <FaTimes /> : <FaBars />}
      </button>

      <div style={{
        maxHeight: showButtons ? "200px" : "0",
        overflow: "hidden",
        transition: "max-height 0.4s ease-in-out, opacity 0.3s ease",
        opacity: showButtons ? 1 : 0
      }}>
        <div className="button-row" style={{
          transform: showButtons ? "translateY(0)" : "translateY(-20px)",
          transition: "transform 0.3s ease"
        }}>
          <button className="action-btn filter" onClick={() => setFilterVisible(true)}>
            <FaSearch style={{ marginRight: "8px" }} /> Filter
          </button>
          <button className="action-btn upload" onClick={() => setUploadVisible(true)}>
            <FaFileUpload style={{ marginRight: "8px" }} /> Upload Excel
          </button>
          <button
            className="action-btn stock"
            onClick={() => {
              console.log("Navigating to Stock Management");
              navigate("/stock-management");
            }}
          >
            <FaChartBar style={{ marginRight: "8px" }} /> Stock Management
          </button>
          <button className="action-btn reorder" onClick={() => setReorderVisible(true)}>
            <FaBox style={{ marginRight: "8px" }} /> Reorder Level ({reorderProducts.length})
          </button>
          <button
            className="action-btn"
            onClick={() => setRfidUploadVisible(true)}
            style={{ backgroundColor: "#6f42c1" }}
          >
            <FaIdCard style={{ marginRight: "8px" }} /> Upload RFID Data
          </button>
          <button className="action-btn cpu" onClick={() => setCpuPopupVisible(true)}>
            <FaCog style={{ marginRight: "8px" }} /> PRODUCTION VOLUME AND TARGET DATA
          </button>
          <button
            className="action-btn"
            onClick={() => setShowZoneGraphs(true)}
            style={{ backgroundColor: "#28a745" }}
          >
            <FaChartLine style={{ marginRight: "8px" }} /> Zone Wise Graphs
          </button>
          <button
            className="action-btn product-upload"
            onClick={() => setProductExcelUploadVisible(true)}
            style={{ backgroundColor: "#e67e22" }}
          >
            <FaBox style={{ marginRight: "8px" }} /> Product Excel Upload
          </button>
        </div>
      </div>

      {rfidUploadVisible && (
        <div className="popup-overlay" onClick={() => setRfidUploadVisible(false)}>
          <div className="popup" onClick={(e) => e.stopPropagation()}>
            <h3>📇 Upload RFID Data</h3>
            <p style={{ fontSize: "14px", color: "#666", marginBottom: "10px" }}>
              Excel should contain columns: <strong>Card Number, ID Number, Name</strong>
            </p>
            <input type="file" accept=".xlsx,.xls" onChange={handleRfidExcelUpload} />
            {rfidFileName && <p>📄 Selected File: <strong>{rfidFileName}</strong></p>}
            {rfidData.length > 0 && (
              <p style={{ color: "#28a745", fontWeight: "bold" }}>
                ✅ {rfidData.length} RFID entries loaded
              </p>
            )}
            <div className="filter-actions">
              <button onClick={() => setRfidUploadVisible(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {cpuPopupVisible && (
        <div className="popup-overlay" onClick={() => setCpuPopupVisible(false)}>
          <div className="popup" onClick={(e) => e.stopPropagation()}>
            <h3>⚙ CPU Volume & Target</h3>
            <label>Volume:</label>
            <input
              type="number"
              value={cpuVolume}
              onChange={(e) => setCpuVolume(e.target.value)}
            />
            <label>Target:</label>
            <input
              type="number"
              value={cpuTarget}
              onChange={(e) => setCpuTarget(e.target.value)}
            />
            <div className="filter-actions">
              <button onClick={() => setCpuPopupVisible(false)}>Apply</button>
              <button onClick={() => setCpuPopupVisible(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {uploadVisible && (
        <div className="popup-overlay" onClick={() => setUploadVisible(false)}>
          <div className="popup" onClick={(e) => e.stopPropagation()}>
            <h3>📂 Upload Excel File</h3>
            <p style={{ fontSize: "14px", color: "#666", marginBottom: "10px" }}>
              Excel should contain columns: <strong>Material, Material Description, Unrestricted</strong>
            </p>
            <input type="file" accept=".xlsx,.xls" onChange={handleExcelUpload} />
            {selectedFileName && <p>📄 Selected File: <strong>{selectedFileName}</strong></p>}
            <div className="filter-actions">
              <button onClick={() => setUploadVisible(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {productExcelUploadVisible && (
        <div className="popup-overlay" onClick={() => setProductExcelUploadVisible(false)}>
          <div className="popup" onClick={(e) => e.stopPropagation()}>
            <h3>📦 Upload Product Excel</h3>
            <p style={{ fontSize: "14px", color: "#666", marginBottom: "10px" }}>
              Excel should contain columns: <strong>Part Number, Description, Price, Current Stock</strong>
            </p>
            <p style={{ fontSize: "12px", color: "#999", marginBottom: "15px" }}>
              Products from the catalog not found in this Excel will be marked as "Out of Stock"
            </p>
            <input type="file" accept=".xlsx,.xls" onChange={handleProductExcelUpload} />
            {productExcelFileName && <p>📄 Selected File: <strong>{productExcelFileName}</strong></p>}
            {productExcelData.length > 0 && (
              <p style={{ color: "#28a745", fontWeight: "bold" }}>
                ✅ {productExcelData.length} products loaded from Excel
              </p>
            )}
            <div className="filter-actions">
              <button onClick={() => setProductExcelUploadVisible(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {filterVisible && (
        <div className="filter-overlay" onClick={() => setFilterVisible(false)}>
          <div className="filter-popup" onClick={(e) => e.stopPropagation()}>
            <h3>Filter Orders</h3>
            <label>Date:</label>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            <label>Status:</label>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option>All</option>
              <option>Pending</option>
              <option>Approved</option>
              <option>Partial</option>
              <option>Delivered</option>
              <option>Rejected</option>
            </select>
            <label>Category:</label>
            <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
              <option>All</option>
              {allCategories.map((cat, idx) => (
                <option key={idx} value={cat}>{cat}</option>
              ))}
            </select>

            <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
              <button
                onClick={() => setFilterVisible(false)}
                style={{
                  flex: 1,
                  padding: "10px",
                  backgroundColor: "#28a745",
                  color: "#fff",
                  border: "none",
                  borderRadius: "5px",
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                Apply
              </button>
              <button
                onClick={() => { setFilterDate(""); setFilterStatus("All"); setFilterCategory("All"); setFilterVisible(false); }}
                style={{
                  flex: 1,
                  padding: "10px",
                  backgroundColor: "#dc3545",
                  color: "#fff",
                  border: "none",
                  borderRadius: "5px",
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                Reset
              </button>
            </div>

            <div style={{ marginTop: "10px" }}>
              <button
                onClick={downloadFilteredExcel}
                style={{
                  width: "100%",
                  backgroundColor: "#17a2b8",
                  color: "#fff",
                  padding: "10px",
                  border: "none",
                  borderRadius: "5px",
                  cursor: "pointer",
                }}
              >
                ⬇ Download Excel
              </button>
            </div>
          </div>
        </div>
      )}

      {reorderVisible && (
        <div className="popup-overlay">
          <div className="popup">
            <h3>📦 Products Below Reorder Level</h3>
            {reorderProducts.length === 0 ? (
              <p>✅ All products are above reorder level.</p>
            ) : (
              <div style={{ maxHeight: "400px", overflowY: "auto" }}>
                {reorderProducts.map((p, idx) => (
                  <div key={idx} className="reorder-item" style={{
                    padding: "10px",
                    margin: "5px 0",
                    backgroundColor: "#f8d7da",
                    borderRadius: "5px",
                    border: "1px solid #f5c6cb"
                  }}>
                    <strong>{p.partNumber}</strong> - {p.description}
                    <br />
                    📊 Current Stock: <span style={{ color: "red", fontWeight: "bold" }}>{p.currentStock}</span>
                    <br />
                    🔄 ROL: <span style={{ color: "orange", fontWeight: "bold" }}>{p.rol}</span> |
                    📦 ROQ: <span style={{ color: "green", fontWeight: "bold" }}>{p.roq}</span>
                  </div>
                ))}
              </div>
            )}
            <button onClick={() => setReorderVisible(false)} style={{ marginTop: "15px" }}>Close</button>
          </div>
        </div>
      )}

      <div className="graph-section" style={{ display: "flex", gap: "10px", flexWrap: "nowrap", width: "100%", overflowX: "auto" }}>
        <div style={{ flex: 1, minWidth: "200px" }}>
          <h3>Monthly Orders Count</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="count" fill="#8884d8" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={{ flex: 1, minWidth: "300px" }}>
          <h3>Orders by Zone</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={zoneData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="zone" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="Line 1" fill="#8884d8" name="Line 1 Orders" />
              <Bar dataKey="Line 2" fill="#82ca9d" name="Line 2 Orders" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={{ flex: 1, minWidth: "200px" }}>
          <h3>Trim & Chassis #1 CPU</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={line1MonthlyCost}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="Fixed Cost - Material" stackId="a" fill="#8884d8" />
              <Bar dataKey="Variable Cost - Labour" stackId="a" fill="#82ca9d" />
              <Bar
                dataKey="PPE's (Personal Protective Equipments)"
                stackId="a"
                fill="#ffc658"
              />
              {cpuVolume && <Bar dataKey="cpu" fill="#ff4d4f" />}
              {cpuTarget && (
                <Line
                  type="monotone"
                  dataKey="cpuTarget"
                  stroke="#000"
                  strokeDasharray="5 5"
                  dot={false}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={{ flex: 1, minWidth: "200px" }}>
          <h3>Trim & Chassis #2 CPU</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={line2MonthlyCost}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="Fixed Cost - Material" stackId="a" fill="#8884d8" />
              <Bar dataKey="Variable Cost - Labour" stackId="a" fill="#82ca9d" />
              <Bar
                dataKey="PPE's (Personal Protective Equipments)"
                stackId="a"
                fill="#ffc658"
              />
              {cpuVolume && <Bar dataKey="cpu" fill="#ff4d4f" />}
              {cpuTarget && (
                <Line
                  type="monotone"
                  dataKey="cpuTarget"
                  stroke="#000"
                  strokeDasharray="5 5"
                  dot={false}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Emp ID</th>
              <th>Dept</th>
              <th>Shop</th>
              <th>Zone</th>
              <th>Date</th>
              <th>Category</th>
              <th>Items</th>
              <th>Location</th>
              <th>Status</th>
              <th>Received By</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.map((o) => {
              const displayDate = formatDate(o.date || o.userDetails?.date || o.userDetails?.orderDate);

              const orderCategories = [...new Set(o.cart.map(item => getCategoryForPartNumber(item.partNumber)))];

              const deliveryBatchCount = [...new Set((o.deliveredItems || []).map(di => di.deliveryDate))].length;
              const collectionCount = (o.collectionHistory || []).length;
              const needsScan = deliveryBatchCount > collectionCount;

              // Check if buttons should be enabled - only for "Approved" status
              const isApproved = o.status === "Approved" || o.status === "Partial";

              return (
                <tr key={o.id}>
                  <td>{o.userDetails?.name || "N/A"}</td>
                  <td>{o.userDetails?.empId || "N/A"}</td>
                  <td>{o.userDetails?.dept || "N/A"}</td>
                  <td>{o.userDetails?.shop || "N/A"}</td>
                  <td>{o.userDetails?.zone || "N/A"}</td>
                  <td>{displayDate}</td>
                  <td>
                    {orderCategories.map((cat, idx) => (
                      <div key={idx}>{cat}</div>
                    ))}
                  </td>
                  <td>
                    {o.cart.map((i) => (
                      <div key={i.id}>
                        {i.partNumber} - {i.description} (x{i.quantity})
                      </div>
                    ))}
                  </td>
                  <td>
                    {o.cart.map((i) => {
                      const productInfo = products.find((p) => p.partNumber === i.partNumber);
                      return (
                        <div key={i.id}>
                          {i.partNumber} - {productInfo ? productInfo.location : "N/A"}
                        </div>
                      );
                    })}
                  </td>
                  <td>{o.status}</td>
                  <td>
                    {(() => {
                      const history = o.collectionHistory || [];

                      if (history.length > 0) {
                        return (
                          <div style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "5px",
                            maxWidth: "250px"
                          }}>
                            {history.map((entry, idx) => (
                              <div
                                key={idx}
                                style={{
                                  padding: "5px 8px",
                                  borderRadius: "4px",
                                  fontSize: "12px",
                                  backgroundColor: entry.type === "Partial" ? "#fff3cd" : "#d4edda",
                                  border: entry.type === "Partial" ? "1px solid #ffc107" : "1px solid #28a745",
                                  color: "#000",
                                }}
                              >
                                <div style={{ fontWeight: "bold" }}>
                                  {entry.type === "Partial" ? "🟡 Partial" : "🟢 Full"} Collection
                                </div>
                                <div>{entry.collectedBy}</div>
                                <div style={{ fontSize: "10px", color: "#666" }}>
                                  {entry.timestamp}
                                </div>
                              </div>
                            ))}
                            {needsScan && (
                              <button
                                className="rfid-btn"
                                onClick={() => {
                                  setWaitingForRfid(o.id);
                                  setRfidInput("");
                                }}
                                style={{
                                  backgroundColor: waitingForRfid === o.id ? "#ffc107" : "#007bff",
                                  color: "#fff",
                                  border: "none",
                                  padding: "5px 10px",
                                  borderRadius: "4px",
                                  cursor: "pointer",
                                  fontWeight: "bold",
                                  marginTop: "5px",
                                }}
                              >
                                {waitingForRfid === o.id ? "⏳ Waiting..." : "📡 Scan ID"}
                              </button>
                            )}
                          </div>
                        );
                      } else {
                        return (
                          <button
                            className="rfid-btn"
                            onClick={() => {
                              if (needsScan) {
                                setWaitingForRfid(o.id);
                                setRfidInput("");
                              }
                            }}
                            disabled={!needsScan}
                            style={{
                              backgroundColor:
                                !needsScan ? "#6c757d" :
                                  waitingForRfid === o.id ? "#ffc107" : "#007bff",
                              color: "#fff",
                              border: "none",
                              padding: "5px 10px",
                              borderRadius: "4px",
                              cursor: !needsScan ? "not-allowed" : "pointer",
                              fontWeight: "bold",
                              opacity: !needsScan ? 0.6 : 1,
                            }}
                          >
                            {waitingForRfid === o.id ? "⏳ Waiting..." : "📡 Scan ID"}
                          </button>
                        );
                      }
                    })()}
                  </td>
                  <td>
                    <button
                      className={`approve-btn ${o.status === "Partial"
                        ? "partial"
                        : o.status === "Delivered"
                          ? "delivered"
                          : ""
                        }`}
                      onClick={() => openPopup(o)}
                      disabled={!isApproved}
                      style={{
                        opacity: !isApproved ? 0.5 : 1,
                        cursor: !isApproved ? "not-allowed" : "pointer"
                      }}
                    >
                      {o.status === "Partial"
                        ? "Partial"
                        : o.status === "Delivered"
                          ? "Delivered"
                          : "Approve"}
                    </button>
                    <button
                      className="reject-btn"
                      onClick={() => updateStatus(o.id, true)}
                      disabled={!isApproved}
                      style={{
                        opacity: !isApproved ? 0.5 : 1,
                        cursor: !isApproved ? "not-allowed" : "pointer"
                      }}
                    >
                      ❌ Reject
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {popupOrder && (
        <div className="popup-overlay">
          <div className="popup">
            <h3>Select Delivered Quantities</h3>
            {popupOrder.cart.map((item, index) => {
              const uniqueKey = `${item.partNumber}_${item.id}`;
              const initialValue = initialQuantities[uniqueKey] || 0;

              // Get current stock for this product
              const product = products.find(p => p.partNumber && p.partNumber.toLowerCase() === item.partNumber.toLowerCase());
              const currentStock = product?.currentStock !== undefined ? Number(product.currentStock) : null;
              const isOutOfStock = currentStock !== null && currentStock <= 0;

              return (
                <div key={uniqueKey} className="checkbox-item" style={{ marginBottom: "10px" }}>
                  <label>
                    {item.partNumber} - {item.description} (Requested: {item.quantity})
                    {currentStock !== null && (
                      <span style={{
                        marginLeft: "10px",
                        padding: "2px 8px",
                        borderRadius: "4px",
                        fontSize: "12px",
                        fontWeight: "bold",
                        backgroundColor: isOutOfStock ? "#dc3545" : "#28a745",
                        color: "white"
                      }}>
                        {isOutOfStock ? "❌ Out of Stock" : `✅ Stock: ${currentStock}`}
                      </span>
                    )}
                  </label>

                  {item.quantity === 1 ? (
                    <input
                      type="checkbox"
                      checked={deliveredQuantities[uniqueKey] === 1}
                      onChange={(e) =>
                        setDeliveredQuantities((prev) => ({
                          ...prev,
                          [uniqueKey]: e.target.checked ? 1 : 0,
                        }))
                      }
                      style={{ marginLeft: "10px" }}
                    />
                  ) : (
                    <input
                      type="number"
                      min={initialValue}
                      max={item.quantity}
                      value={deliveredQuantities[uniqueKey] || 0}
                      onChange={(e) =>
                        setDeliveredQuantities((prev) => ({
                          ...prev,
                          [uniqueKey]: Number(e.target.value),
                        }))
                      }
                      style={{ width: "60px", marginLeft: "10px" }}
                    />
                  )}
                </div>
              );
            })}
            <button onClick={() => updateStatus(popupOrder.id)}>Confirm Delivery</button>
            <button onClick={() => setPopupOrder(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}