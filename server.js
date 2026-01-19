const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// 정적 파일 제공
app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// 게임 방 관리
const rooms = new Map();

class GameRoom {
    constructor(roomId) {
        this.roomId = roomId;
        this.players = [];
        this.gameStarted = false;
    }

    addPlayer(playerId, playerName) {
        if (this.players.length < 2) {
            this.players.push({
                id: playerId,
                name: playerName,
                ready: false,
                score: 0,
                lines: 0,
                gameOver: false
            });
            return true;
        }
        return false;
    }

    removePlayer(playerId) {
        this.players = this.players.filter(p => p.id !== playerId);
        if (this.players.length === 0) {
            return true; // 방 삭제
        }
        this.gameStarted = false;
        return false;
    }

    getPlayer(playerId) {
        return this.players.find(p => p.id === playerId);
    }

    getOpponent(playerId) {
        return this.players.find(p => p.id !== playerId);
    }

    isFull() {
        return this.players.length >= 2;
    }

    canStart() {
        return this.players.length === 2 && this.players.every(p => p.ready);
    }
}

io.on('connection', (socket) => {
    console.log('플레이어 연결:', socket.id);

    // 방 생성
    socket.on('create-room', (playerName, callback) => {
        const roomId = generateRoomId();
        const room = new GameRoom(roomId);
        room.addPlayer(socket.id, playerName);
        rooms.set(roomId, room);
        socket.join(roomId);
        socket.roomId = roomId;
        socket.playerName = playerName;

        console.log(`방 생성: ${roomId}, 플레이어: ${playerName}`);
        callback({ success: true, roomId, playerNumber: 1 });
    });

    // 방 참가
    socket.on('join-room', (data, callback) => {
        const { roomId, playerName } = data;
        const room = rooms.get(roomId);

        if (!room) {
            callback({ success: false, error: '방을 찾을 수 없습니다.' });
            return;
        }

        if (room.isFull()) {
            callback({ success: false, error: '방이 가득 찼습니다.' });
            return;
        }

        room.addPlayer(socket.id, playerName);
        socket.join(roomId);
        socket.roomId = roomId;
        socket.playerName = playerName;

        console.log(`방 참가: ${roomId}, 플레이어: ${playerName}`);

        // 양쪽 플레이어에게 상태 전송
        io.to(roomId).emit('players-update', {
            players: room.players.map(p => ({ id: p.id, name: p.name, ready: p.ready }))
        });

        callback({ success: true, roomId, playerNumber: 2 });
    });

    // 준비 상태 토글
    socket.on('toggle-ready', () => {
        const room = rooms.get(socket.roomId);
        if (!room) return;

        const player = room.getPlayer(socket.id);
        if (player) {
            player.ready = !player.ready;
            io.to(socket.roomId).emit('players-update', {
                players: room.players.map(p => ({ id: p.id, name: p.name, ready: p.ready }))
            });

            // 모두 준비되면 게임 시작
            if (room.canStart() && !room.gameStarted) {
                room.gameStarted = true;
                io.to(socket.roomId).emit('game-start');
                console.log(`게임 시작: ${socket.roomId}`);
            }
        }
    });

    // 게임 상태 업데이트
    socket.on('game-update', (data) => {
        const room = rooms.get(socket.roomId);
        if (!room) return;

        const player = room.getPlayer(socket.id);
        if (player) {
            player.score = data.score;
            player.lines = data.lines;
        }

        // 상대방에게 상태 전송
        const opponent = room.getOpponent(socket.id);
        if (opponent) {
            io.to(opponent.id).emit('opponent-update', {
                board: data.board,
                score: data.score,
                lines: data.lines,
                currentPiece: data.currentPiece
            });
        }
    });

    // 라인 클리어 공격
    socket.on('attack', (linesCleared) => {
        const room = rooms.get(socket.roomId);
        if (!room) return;

        const opponent = room.getOpponent(socket.id);
        if (opponent && linesCleared > 1) {
            // 2줄 이상 클리어 시 상대방에게 공격
            const attackLines = linesCleared - 1;
            io.to(opponent.id).emit('receive-attack', attackLines);
            console.log(`공격: ${socket.playerName} -> ${opponent.name}, ${attackLines}줄`);
        }
    });

    // 게임 오버
    socket.on('game-over', () => {
        const room = rooms.get(socket.roomId);
        if (!room) return;

        const player = room.getPlayer(socket.id);
        if (player) {
            player.gameOver = true;
        }

        const opponent = room.getOpponent(socket.id);
        if (opponent) {
            io.to(opponent.id).emit('opponent-game-over', {
                winner: true,
                playerName: socket.playerName
            });
        }

        // 자신에게도 패배 메시지
        socket.emit('opponent-game-over', {
            winner: false,
            playerName: opponent ? opponent.name : ''
        });
    });

    // 연결 해제
    socket.on('disconnect', () => {
        console.log('플레이어 연결 해제:', socket.id);
        const roomId = socket.roomId;
        if (roomId) {
            const room = rooms.get(roomId);
            if (room) {
                const shouldDeleteRoom = room.removePlayer(socket.id);

                if (shouldDeleteRoom) {
                    rooms.delete(roomId);
                    console.log(`방 삭제: ${roomId}`);
                } else {
                    // 남은 플레이어에게 알림
                    io.to(roomId).emit('opponent-disconnected');
                    io.to(roomId).emit('players-update', {
                        players: room.players.map(p => ({ id: p.id, name: p.name, ready: p.ready }))
                    });
                }
            }
        }
    });
});

// 랜덤 방 ID 생성
function generateRoomId() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

server.listen(PORT, '0.0.0.0', () => {
    console.log(`=================================`);
    console.log(`테트리스 서버가 시작되었습니다!`);
    console.log(`포트: ${PORT}`);
    console.log(`내부망 접속: http://[서버IP]:${PORT}`);
    console.log(`로컬 접속: http://localhost:${PORT}`);
    console.log(`=================================`);
});
