// 게임 상수
const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const COLORS = {
    I: '#00f0f0',
    O: '#f0f000',
    T: '#a000f0',
    S: '#00f000',
    Z: '#f00000',
    J: '#0000f0',
    L: '#f0a000'
};

// 테트로미노 모양 정의
const SHAPES = {
    I: [
        [[0, 0, 0, 0],
         [1, 1, 1, 1],
         [0, 0, 0, 0],
         [0, 0, 0, 0]],
        [[0, 0, 1, 0],
         [0, 0, 1, 0],
         [0, 0, 1, 0],
         [0, 0, 1, 0]]
    ],
    O: [
        [[1, 1],
         [1, 1]]
    ],
    T: [
        [[0, 1, 0],
         [1, 1, 1],
         [0, 0, 0]],
        [[0, 1, 0],
         [0, 1, 1],
         [0, 1, 0]],
        [[0, 0, 0],
         [1, 1, 1],
         [0, 1, 0]],
        [[0, 1, 0],
         [1, 1, 0],
         [0, 1, 0]]
    ],
    S: [
        [[0, 1, 1],
         [1, 1, 0],
         [0, 0, 0]],
        [[0, 1, 0],
         [0, 1, 1],
         [0, 0, 1]]
    ],
    Z: [
        [[1, 1, 0],
         [0, 1, 1],
         [0, 0, 0]],
        [[0, 0, 1],
         [0, 1, 1],
         [0, 1, 0]]
    ],
    J: [
        [[1, 0, 0],
         [1, 1, 1],
         [0, 0, 0]],
        [[0, 1, 1],
         [0, 1, 0],
         [0, 1, 0]],
        [[0, 0, 0],
         [1, 1, 1],
         [0, 0, 1]],
        [[0, 1, 0],
         [0, 1, 0],
         [1, 1, 0]]
    ],
    L: [
        [[0, 0, 1],
         [1, 1, 1],
         [0, 0, 0]],
        [[0, 1, 0],
         [0, 1, 0],
         [0, 1, 1]],
        [[0, 0, 0],
         [1, 1, 1],
         [1, 0, 0]],
        [[1, 1, 0],
         [0, 1, 0],
         [0, 1, 0]]
    ]
};

// 멀티플레이어 관리자
class MultiplayerManager {
    constructor() {
        this.socket = io();
        this.roomId = null;
        this.playerName = null;
        this.playerNumber = null;
        this.isReady = false;

        this.setupSocketHandlers();
        this.setupLobbyHandlers();
    }

    setupSocketHandlers() {
        // 플레이어 업데이트
        this.socket.on('players-update', (data) => {
            this.updateWaitingRoom(data.players);
        });

        // 게임 시작
        this.socket.on('game-start', () => {
            this.showGameScreen();
            if (window.game) {
                window.game.start();
            }
        });

        // 상대방 업데이트
        this.socket.on('opponent-update', (data) => {
            if (window.game) {
                window.game.updateOpponent(data);
            }
        });

        // 공격 받음
        this.socket.on('receive-attack', (lines) => {
            if (window.game) {
                window.game.receiveAttack(lines);
            }
        });

        // 상대방 게임 오버
        this.socket.on('opponent-game-over', (data) => {
            if (window.game) {
                window.game.showResult(data.winner, data.playerName);
            }
        });

        // 상대방 연결 해제
        this.socket.on('opponent-disconnected', () => {
            alert('상대방이 연결을 끊었습니다.');
            this.returnToLobby();
        });
    }

    setupLobbyHandlers() {
        // 방 만들기
        document.getElementById('create-room-btn').addEventListener('click', () => {
            const playerName = document.getElementById('player-name').value.trim();
            if (!playerName) {
                this.showLobbyMessage('닉네임을 입력하세요.', 'error');
                return;
            }

            this.playerName = playerName;
            this.socket.emit('create-room', playerName, (response) => {
                if (response.success) {
                    this.roomId = response.roomId;
                    this.playerNumber = response.playerNumber;
                    this.showWaitingRoom();
                } else {
                    this.showLobbyMessage('방 생성에 실패했습니다.', 'error');
                }
            });
        });

        // 방 참가
        document.getElementById('join-room-btn').addEventListener('click', () => {
            const playerName = document.getElementById('player-name').value.trim();
            const roomId = document.getElementById('room-id').value.trim().toUpperCase();

            if (!playerName) {
                this.showLobbyMessage('닉네임을 입력하세요.', 'error');
                return;
            }

            if (!roomId) {
                this.showLobbyMessage('방 코드를 입력하세요.', 'error');
                return;
            }

            this.playerName = playerName;
            this.socket.emit('join-room', { roomId, playerName }, (response) => {
                if (response.success) {
                    this.roomId = response.roomId;
                    this.playerNumber = response.playerNumber;
                    this.showWaitingRoom();
                } else {
                    this.showLobbyMessage(response.error, 'error');
                }
            });
        });

        // 준비 버튼
        document.getElementById('ready-btn').addEventListener('click', () => {
            this.isReady = !this.isReady;
            document.getElementById('ready-btn').textContent = this.isReady ? '준비 취소' : '준비';
            this.socket.emit('toggle-ready');
        });

        // 나가기 버튼
        document.getElementById('leave-room-btn').addEventListener('click', () => {
            this.returnToLobby();
        });

        // 방 코드 복사
        document.getElementById('copy-code-btn').addEventListener('click', () => {
            const roomCode = document.getElementById('room-code').textContent;
            navigator.clipboard.writeText(roomCode).then(() => {
                alert('방 코드가 복사되었습니다!');
            });
        });

        // 포기 버튼
        document.getElementById('forfeit-btn').addEventListener('click', () => {
            if (confirm('정말 포기하시겠습니까?')) {
                this.socket.emit('game-over');
            }
        });

        // 로비로 돌아가기
        document.getElementById('return-lobby-btn').addEventListener('click', () => {
            this.returnToLobby();
        });
    }

    showLobbyMessage(message, type) {
        const messageEl = document.getElementById('lobby-message');
        messageEl.textContent = message;
        messageEl.className = `lobby-message ${type}`;
        messageEl.classList.remove('hidden');

        setTimeout(() => {
            messageEl.classList.add('hidden');
        }, 3000);
    }

    showWaitingRoom() {
        document.getElementById('lobby').classList.add('hidden');
        document.getElementById('waiting-room').classList.remove('hidden');
        document.getElementById('room-code').textContent = this.roomId;
    }

    updateWaitingRoom(players) {
        players.forEach((player, index) => {
            const playerInfo = document.getElementById(`player${index + 1}-info`);
            const nameEl = playerInfo.querySelector('.player-name');
            const statusEl = playerInfo.querySelector('.player-status');

            nameEl.textContent = player.name;
            statusEl.textContent = player.ready ? '준비 완료!' : '대기 중...';
            statusEl.className = player.ready ? 'player-status ready' : 'player-status';
        });
    }

    showGameScreen() {
        document.getElementById('waiting-room').classList.add('hidden');
        document.getElementById('game-screen').classList.remove('hidden');

        // 플레이어 이름 설정
        document.getElementById('my-name').textContent = this.playerName;
    }

    returnToLobby() {
        location.reload();
    }

    sendGameUpdate(data) {
        this.socket.emit('game-update', data);
    }

    sendAttack(linesCleared) {
        this.socket.emit('attack', linesCleared);
    }

    sendGameOver() {
        this.socket.emit('game-over');
    }
}

// 게임 클래스
class Game {
    constructor(multiplayerManager) {
        this.mp = multiplayerManager;

        this.myCanvas = document.getElementById('my-canvas');
        this.myCtx = this.myCanvas.getContext('2d');
        this.myNextCanvas = document.getElementById('my-next-canvas');
        this.myNextCtx = this.myNextCanvas.getContext('2d');

        this.opponentCanvas = document.getElementById('opponent-canvas');
        this.opponentCtx = this.opponentCanvas.getContext('2d');

        this.board = this.createBoard();
        this.opponentBoard = this.createBoard();
        this.score = 0;
        this.lines = 0;
        this.gameOver = false;
        this.animationId = null;
        this.lastTime = 0;
        this.dropCounter = 0;
        this.dropInterval = 1000;

        this.currentPiece = null;
        this.nextPiece = null;
        this.opponentPiece = null;

        this.pendingAttackLines = 0;

        this.setupControls();
        this.updateDisplay();
    }

    createBoard() {
        return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    }

    setupControls() {
        document.addEventListener('keydown', (e) => {
            if (this.gameOver) return;

            switch(e.key) {
                case 'ArrowLeft':
                    e.preventDefault();
                    this.move(-1);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    this.move(1);
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    this.drop();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    this.rotate();
                    break;
                case ' ':
                    e.preventDefault();
                    this.hardDrop();
                    break;
            }
        });
    }

    createPiece() {
        const pieces = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
        const type = pieces[Math.floor(Math.random() * pieces.length)];

        return {
            type: type,
            shape: SHAPES[type][0],
            rotation: 0,
            x: Math.floor(COLS / 2) - Math.floor(SHAPES[type][0][0].length / 2),
            y: 0,
            color: COLORS[type]
        };
    }

    start() {
        if (!this.currentPiece) {
            this.currentPiece = this.createPiece();
            this.nextPiece = this.createPiece();
            this.drawNext();
            this.gameLoop(0);
        }
    }

    gameLoop(time = 0) {
        if (this.gameOver) return;

        const deltaTime = time - this.lastTime;
        this.lastTime = time;
        this.dropCounter += deltaTime;

        if (this.dropCounter > this.dropInterval) {
            this.drop();
        }

        this.draw();
        this.animationId = requestAnimationFrame((t) => this.gameLoop(t));
    }

    move(dir) {
        this.currentPiece.x += dir;
        if (this.checkCollision()) {
            this.currentPiece.x -= dir;
        }
    }

    drop() {
        this.currentPiece.y++;
        if (this.checkCollision()) {
            this.currentPiece.y--;
            this.merge();
            const linesCleared = this.clearLines();

            // 공격 전송
            if (linesCleared > 1) {
                this.mp.sendAttack(linesCleared);
            }

            this.currentPiece = this.nextPiece;
            this.nextPiece = this.createPiece();
            this.drawNext();

            if (this.checkCollision()) {
                this.endGame();
            }

            // 서버에 상태 전송
            this.sendState();
        }
        this.dropCounter = 0;
    }

    hardDrop() {
        while (!this.checkCollision()) {
            this.currentPiece.y++;
        }
        this.currentPiece.y--;
        this.merge();
        const linesCleared = this.clearLines();

        // 공격 전송
        if (linesCleared > 1) {
            this.mp.sendAttack(linesCleared);
        }

        this.currentPiece = this.nextPiece;
        this.nextPiece = this.createPiece();
        this.drawNext();

        if (this.checkCollision()) {
            this.endGame();
        }

        this.dropCounter = 0;
        this.sendState();
    }

    rotate() {
        const piece = this.currentPiece;
        const shapes = SHAPES[piece.type];
        const nextRotation = (piece.rotation + 1) % shapes.length;
        const originalShape = piece.shape;
        const originalRotation = piece.rotation;

        piece.shape = shapes[nextRotation];
        piece.rotation = nextRotation;

        if (this.checkCollision()) {
            piece.shape = originalShape;
            piece.rotation = originalRotation;
        }
    }

    checkCollision() {
        const shape = this.currentPiece.shape;
        for (let y = 0; y < shape.length; y++) {
            for (let x = 0; x < shape[y].length; x++) {
                if (shape[y][x]) {
                    const newX = this.currentPiece.x + x;
                    const newY = this.currentPiece.y + y;

                    if (newX < 0 || newX >= COLS || newY >= ROWS) {
                        return true;
                    }

                    if (newY >= 0 && this.board[newY][newX]) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    merge() {
        const shape = this.currentPiece.shape;
        for (let y = 0; y < shape.length; y++) {
            for (let x = 0; x < shape[y].length; x++) {
                if (shape[y][x]) {
                    const boardY = this.currentPiece.y + y;
                    const boardX = this.currentPiece.x + x;
                    if (boardY >= 0) {
                        this.board[boardY][boardX] = this.currentPiece.color;
                    }
                }
            }
        }
    }

    clearLines() {
        let linesCleared = 0;

        for (let y = ROWS - 1; y >= 0; y--) {
            if (this.board[y].every(cell => cell !== 0)) {
                this.board.splice(y, 1);
                this.board.unshift(Array(COLS).fill(0));
                linesCleared++;
                y++;
            }
        }

        if (linesCleared > 0) {
            this.lines += linesCleared;
            this.score += [0, 100, 300, 500, 800][linesCleared];
            this.updateDisplay();
        }

        return linesCleared;
    }

    receiveAttack(attackLines) {
        // 공격 라인을 아래에 추가
        for (let i = 0; i < attackLines; i++) {
            this.board.pop();
            const newLine = Array(COLS).fill('#808080');
            const emptySpot = Math.floor(Math.random() * COLS);
            newLine[emptySpot] = 0;
            this.board.unshift(newLine);
        }

        // 현재 블록이 겹치는지 확인
        if (this.checkCollision()) {
            this.currentPiece.y -= attackLines;
            if (this.currentPiece.y < 0) {
                this.endGame();
            }
        }
    }

    endGame() {
        this.gameOver = true;
        cancelAnimationFrame(this.animationId);
        this.mp.sendGameOver();
    }

    sendState() {
        this.mp.sendGameUpdate({
            board: this.board,
            score: this.score,
            lines: this.lines,
            currentPiece: this.currentPiece
        });
    }

    updateOpponent(data) {
        this.opponentBoard = data.board;
        this.opponentPiece = data.currentPiece;
        document.getElementById('opponent-score').textContent = data.score;
        document.getElementById('opponent-lines').textContent = data.lines;

        // 상대방 이름 설정 (첫 업데이트 시)
        if (!this.opponentNameSet) {
            this.opponentNameSet = true;
        }

        this.drawOpponent();
    }

    showResult(isWinner, opponentName) {
        const resultDiv = document.getElementById('game-result');
        const titleEl = document.getElementById('result-title');
        const messageEl = document.getElementById('result-message');

        if (opponentName) {
            document.getElementById('opponent-name').textContent = opponentName;
        }

        if (isWinner) {
            titleEl.textContent = '승리!';
            titleEl.className = 'win';
            messageEl.textContent = `${opponentName}님이 게임오버 되었습니다!`;
        } else {
            titleEl.textContent = '패배...';
            titleEl.className = 'lose';
            messageEl.textContent = '게임 오버!';
        }

        document.getElementById('final-score').textContent = this.score;
        document.getElementById('final-lines').textContent = this.lines;
        resultDiv.classList.remove('hidden');
    }

    updateDisplay() {
        document.getElementById('my-score').textContent = this.score;
        document.getElementById('my-lines').textContent = this.lines;
    }

    draw() {
        // 내 보드 그리기
        this.myCtx.fillStyle = '#1a1a2e';
        this.myCtx.fillRect(0, 0, this.myCanvas.width, this.myCanvas.height);

        this.drawBoard(this.board, this.myCtx);
        if (this.currentPiece) {
            this.drawPiece(this.currentPiece, this.myCtx);
        }
    }

    drawOpponent() {
        // 상대방 보드 그리기
        this.opponentCtx.fillStyle = '#1a1a2e';
        this.opponentCtx.fillRect(0, 0, this.opponentCanvas.width, this.opponentCanvas.height);

        this.drawBoard(this.opponentBoard, this.opponentCtx);
        if (this.opponentPiece) {
            this.drawPiece(this.opponentPiece, this.opponentCtx);
        }
    }

    drawBoard(board, context) {
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (board[y][x]) {
                    context.fillStyle = board[y][x];
                    context.fillRect(x * BLOCK_SIZE, y * BLOCK_SIZE, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
                }
            }
        }
    }

    drawPiece(piece, context) {
        context.fillStyle = piece.color;
        const shape = piece.shape;

        for (let y = 0; y < shape.length; y++) {
            for (let x = 0; x < shape[y].length; x++) {
                if (shape[y][x]) {
                    context.fillRect(
                        (piece.x + x) * BLOCK_SIZE,
                        (piece.y + y) * BLOCK_SIZE,
                        BLOCK_SIZE - 1,
                        BLOCK_SIZE - 1
                    );
                }
            }
        }
    }

    drawNext() {
        this.myNextCtx.fillStyle = '#ffffff';
        this.myNextCtx.fillRect(0, 0, this.myNextCanvas.width, this.myNextCanvas.height);

        if (this.nextPiece) {
            this.myNextCtx.fillStyle = this.nextPiece.color;
            const shape = this.nextPiece.shape;
            const blockSize = 25;
            const offsetX = (this.myNextCanvas.width - shape[0].length * blockSize) / 2;
            const offsetY = (this.myNextCanvas.height - shape.length * blockSize) / 2;

            for (let y = 0; y < shape.length; y++) {
                for (let x = 0; x < shape[y].length; x++) {
                    if (shape[y][x]) {
                        this.myNextCtx.fillRect(
                            offsetX + x * blockSize,
                            offsetY + y * blockSize,
                            blockSize - 1,
                            blockSize - 1
                        );
                    }
                }
            }
        }
    }
}

// 초기화
let multiplayerManager;
let game;

window.addEventListener('DOMContentLoaded', () => {
    multiplayerManager = new MultiplayerManager();
    game = new Game(multiplayerManager);
    window.game = game;
});
