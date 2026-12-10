// Rehearsal only. Fixed TCP destination, no database access or credentials.
import net from 'node:net';
const server=net.createServer(client=>{
 const upstream=net.createConnection({host:'app',port:3000});
 const close=()=>{client.destroy();upstream.destroy();};
 client.on('error',close);upstream.on('error',close);
 client.on('close',()=>upstream.destroy());upstream.on('close',()=>client.destroy());
 client.setTimeout(1800000,close);upstream.setTimeout(1800000,close);
 client.pipe(upstream);upstream.pipe(client);
});
server.maxConnections=64;
server.on('error',()=>{console.error('Rehearsal gateway failed');process.exitCode=1;});
server.listen(3000,'0.0.0.0',()=>console.log('Rehearsal gateway ready'));
