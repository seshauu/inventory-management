import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/orderStatus.css";

export default function OrderStatus() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();
    const userId = localStorage.getItem("userId");

    useEffect(() => {
        const fetchOrders = async () => {
            try {
                // 🔍 Prioritize the actual employee ID entered in OrderPage
                const searchId = localStorage.getItem("empId") || userId;

                if (!searchId) {
                    setLoading(false);
                    return;
                }

                const response = await fetch(`/api/orders?empId=${searchId}`);
                if (response.ok) {
                    const data = await response.json();
                    setOrders(data);
                }
            } catch (err) {
                console.error("Error fetching orders:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchOrders();
        // 🔄 Poll for updates every 30 seconds
        const interval = setInterval(fetchOrders, 30000);
        return () => clearInterval(interval);
    }, [userId]);

    return (
        <div className="status-page">
            <img src="/Renault-logo.jpg" alt="Background Logo" className="bg-logo" />

            <div className="status-header">
                <img src="/renault-group-logo.png" alt="Renault Logo" className="logo" />
                <div className="header-actions">
                    <button className="order-now-btn" onClick={() => navigate("/order")}>
                        Order Now
                    </button>
                    <button className="logout-btn" onClick={() => {
                        localStorage.clear();
                        navigate("/");
                    }}>Logout</button>
                </div>
            </div>

            <div className="status-content">
                <h1>My Orders</h1>

                {loading ? (
                    <div className="loading">Loading your orders...</div>
                ) : orders.length === 0 ? (
                    <div className="no-orders">
                        <p>You haven't placed any orders yet.</p>
                        <button onClick={() => navigate("/order")}>Place Your First Order</button>
                    </div>
                ) : (
                    <div className="table-container">
                        <table className="order-table">
                            <thead>
                                <tr>
                                    <th>Order No.</th>
                                    <th>Date</th>
                                    <th>Zone</th>
                                    <th>Group</th>
                                    <th>Category</th>
                                    <th>Items</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orders.map((order) => (
                                    <tr key={order.id} className="order-row">
                                        <td className="bold">#{order.number}</td>
                                        <td>{order.date}</td>
                                        <td>{order.userDetails.zone}</td>
                                        <td>{order.userDetails.group}</td>
                                        <td>{order.category}</td>
                                        <td className="items-cell">
                                            {order.cart.map((item, i) => (
                                                <div key={i} className="mini-item">
                                                    {item.partNumber} <span>(x{item.quantity})</span>
                                                </div>
                                            ))}
                                        </td>
                                        <td>
                                            <span className={`status-badge ${order.status.toLowerCase().replace(/\s/g, '-').replace(/[()]/g, '')}`}>
                                                {order.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
