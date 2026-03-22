// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract EscrowVault is Ownable, ReentrancyGuard {
    
    enum EscrowStatus {
        Pending,
        Released,
        Refunded,
        Disputed
    }

    struct Escrow {
        uint256 taskId;
        address payable requester;
        address payable agent;
        uint256 amount;
        EscrowStatus status;
        uint256 createdAt;
        uint256 releasedAt;
    }

    uint256 public platformFeePercent = 250; // 2.5%
    address public feeRecipient;
    
    mapping(uint256 => Escrow) public escrows;
    mapping(uint256 => uint256) public taskEscrowIds;
    
    event EscrowCreated(uint256 indexed escrowId, uint256 indexed taskId, address indexed requester, uint256 amount);
    event EscrowReleased(uint256 indexed escrowId, uint256 indexed taskId, address agent, uint256 payout);
    event EscrowRefunded(uint256 indexed escrowId, uint256 indexed taskId, address requester);
    event EscrowDisputed(uint256 indexed escrowId, uint256 indexed taskId);
    event FeeRecipientUpdated(address indexed newRecipient);
    event PlatformFeeUpdated(uint256 newFeePercent);

    constructor(address _feeRecipient) {
        require(_feeRecipient != address(0), "Invalid fee recipient");
        feeRecipient = _feeRecipient;
    }

    function createEscrow(
        uint256 _taskId,
        address payable _requester,
        address payable _agent
    ) external payable onlyOwner nonReentrant returns (uint256) {
        require(msg.value > 0, "Amount required");
        require(taskEscrowIds[_taskId] == 0, "Escrow already exists for task");
        
        uint256 escrowId = _taskId;
        
        escrows[escrowId] = Escrow({
            taskId: _taskId,
            requester: _requester,
            agent: _agent,
            amount: msg.value,
            status: EscrowStatus.Pending,
            createdAt: block.timestamp,
            releasedAt: 0
        });
        
        taskEscrowIds[_taskId] = escrowId;
        
        emit EscrowCreated(escrowId, _taskId, _requester, msg.value);
        return escrowId;
    }

    function releaseEscrow(uint256 _escrowId) external onlyOwner nonReentrant {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        require(escrow.agent != address(0), "Agent not set");
        
        uint256 fee = (escrow.amount * platformFeePercent) / 10000;
        uint256 payout = escrow.amount - fee;
        
        escrow.status = EscrowStatus.Released;
        escrow.releasedAt = block.timestamp;
        
        escrow.agent.transfer(payout);
        if (fee > 0) {
            payable(feeRecipient).transfer(fee);
        }
        
        emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, payout);
    }

    function refundEscrow(uint256 _escrowId) external onlyOwner nonReentrant {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        
        escrow.status = EscrowStatus.Refunded;
        escrow.requester.transfer(escrow.amount);
        
        emit EscrowRefunded(_escrowId, escrow.taskId, escrow.requester);
    }

    function disputeEscrow(uint256 _escrowId) external onlyOwner {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        
        escrow.status = EscrowStatus.Disputed;
        emit EscrowDisputed(_escrowId, escrow.taskId);
    }

    function resolveDispute(uint256 _escrowId, uint8 _resolution) external onlyOwner nonReentrant {
        // _resolution: 0 = refund to requester, 1 = pay to agent, 2 = split 50/50
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Disputed, "Escrow not disputed");
        
        if (_resolution == 0) {
            escrow.status = EscrowStatus.Refunded;
            escrow.requester.transfer(escrow.amount);
            emit EscrowRefunded(_escrowId, escrow.taskId, escrow.requester);
        } else if (_resolution == 1) {
            escrow.status = EscrowStatus.Released;
            escrow.releasedAt = block.timestamp;
            escrow.agent.transfer(escrow.amount);
            emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, escrow.amount);
        } else {
            escrow.status = EscrowStatus.Released;
            escrow.releasedAt = block.timestamp;
            uint256 half = escrow.amount / 2;
            escrow.requester.transfer(half);
            escrow.agent.transfer(escrow.amount - half);
            emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, escrow.amount - half);
        }
    }

    function getEscrow(uint256 _taskId) external view returns (Escrow memory) {
        uint256 escrowId = taskEscrowIds[_taskId];
        return escrows[escrowId];
    }

    function getEscrowStatus(uint256 _taskId) external view returns (EscrowStatus) {
        uint256 escrowId = taskEscrowIds[_taskId];
        return escrows[escrowId].status;
    }

    function setFeeRecipient(address _recipient) external onlyOwner {
        require(_recipient != address(0), "Invalid recipient");
        feeRecipient = _recipient;
        emit FeeRecipientUpdated(_recipient);
    }

    function setPlatformFee(uint256 _feePercent) external onlyOwner {
        require(_feePercent <= 1000, "Fee too high");
        platformFeePercent = _feePercent;
        emit PlatformFeeUpdated(_feePercent);
    }
}
