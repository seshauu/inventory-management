import socket

smtp_server = "asmtp1.renault.fr"  # Server name IT gave
smtp_port = 25                       # Usually 25 or 587

sock = socket.socket()
sock.settimeout(5)
result = sock.connect_ex((smtp_server, smtp_port))
sock.close()

if result == 0:
    print(f"✅ SMTP server {smtp_server} reachable on port {smtp_port}")
else:
    print(f"❌ Cannot connect to {smtp_server} on port {smtp_port}")
