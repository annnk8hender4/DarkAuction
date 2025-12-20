pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract DarkAuction is ZamaEthereumConfig {
    
    struct Auction {
        string nftId;                    
        euint32 encryptedBid;        
        uint256 startTime;          
        uint256 endTime;          
        address highestBidder;            
        uint256 timestamp;             
        uint32 decryptedBid; 
        bool isSettled; 
    }
    
    mapping(string => Auction) public auctions;
    string[] public auctionIds;
    
    event AuctionCreated(string indexed auctionId, address indexed creator);
    event BidPlaced(string indexed auctionId, address indexed bidder);
    event AuctionSettled(string indexed auctionId, address indexed winner);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createAuction(
        string calldata auctionId,
        string calldata nftId,
        uint256 startTime,
        uint256 endTime
    ) external {
        require(bytes(auctions[auctionId].nftId).length == 0, "Auction already exists");
        
        auctions[auctionId] = Auction({
            nftId: nftId,
            encryptedBid: euint32(0),
            startTime: startTime,
            endTime: endTime,
            highestBidder: address(0),
            timestamp: block.timestamp,
            decryptedBid: 0,
            isSettled: false
        });
        
        auctionIds.push(auctionId);
        
        emit AuctionCreated(auctionId, msg.sender);
    }
    
    function placeBid(
        string calldata auctionId,
        externalEuint32 encryptedBid,
        bytes calldata inputProof
    ) external {
        require(bytes(auctions[auctionId].nftId).length > 0, "Auction does not exist");
        require(block.timestamp >= auctions[auctionId].startTime, "Auction not started");
        require(block.timestamp <= auctions[auctionId].endTime, "Auction ended");
        require(!auctions[auctionId].isSettled, "Auction settled");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedBid, inputProof)), "Invalid encrypted bid");
        
        euint32 currentBid = auctions[auctionId].encryptedBid;
        euint32 newBid = FHE.fromExternal(encryptedBid, inputProof);
        
        if (currentBid != euint32(0)) {
            require(FHE.gt(newBid, currentBid), "New bid must be higher");
        }
        
        auctions[auctionId].encryptedBid = newBid;
        auctions[auctionId].highestBidder = msg.sender;
        
        FHE.allowThis(auctions[auctionId].encryptedBid);
        FHE.makePubliclyDecryptable(auctions[auctionId].encryptedBid);
        
        emit BidPlaced(auctionId, msg.sender);
    }
    
    function settleAuction(
        string calldata auctionId, 
        bytes memory abiEncodedClearBid,
        bytes memory decryptionProof
    ) external {
        require(bytes(auctions[auctionId].nftId).length > 0, "Auction does not exist");
        require(block.timestamp > auctions[auctionId].endTime, "Auction not ended");
        require(!auctions[auctionId].isSettled, "Auction already settled");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(auctions[auctionId].encryptedBid);
        
        FHE.checkSignatures(cts, abiEncodedClearBid, decryptionProof);
        
        uint32 decodedBid = abi.decode(abiEncodedClearBid, (uint32));
        
        auctions[auctionId].decryptedBid = decodedBid;
        auctions[auctionId].isSettled = true;
        
        emit AuctionSettled(auctionId, auctions[auctionId].highestBidder);
    }
    
    function getAuction(string calldata auctionId) external view returns (
        string memory nftId,
        uint256 startTime,
        uint256 endTime,
        address highestBidder,
        uint256 timestamp,
        bool isSettled,
        uint32 decryptedBid
    ) {
        require(bytes(auctions[auctionId].nftId).length > 0, "Auction does not exist");
        Auction storage auction = auctions[auctionId];
        
        return (
            auction.nftId,
            auction.startTime,
            auction.endTime,
            auction.highestBidder,
            auction.timestamp,
            auction.isSettled,
            auction.decryptedBid
        );
    }
    
    function getAllAuctionIds() external view returns (string[] memory) {
        return auctionIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}