# DarkAuction: The Opaque NFT Auction House 

DarkAuction leverages **Zama's Fully Homomorphic Encryption (FHE) technology** to create a revolutionary opaque auction mechanism for NFTs. By ensuring that bidding processes and the highest bid remain confidential until completion, DarkAuction enhances the fairness and privacy of NFT transactions in a secure environment, promoting trust among participants.

## The Problem to Solve 

In the current NFT market, transparency and bidding visibility can lead to a multitude of issues. Auction participants may face concerns regarding bid manipulation, lack of privacy, or uneven playing fields. These challenges create an environment of distrust and can deter potential bidders, ultimately hindering engagement and innovation in the NFT space.

## The FHE Solution

DarkAuction addresses these challenges through its unique implementation of **Zama's Fully Homomorphic Encryption technology**. By using open-source libraries like **Concrete** and the **zama-fhe SDK**, DarkAuction ensures that all bids are encrypted and sealed during the bidding process. Only the most significant bid is compared in a homomorphic manner, allowing for a transparent settlement without exposing the underlying bids to anyone, maintaining the confidentiality and integrity of participants' offers.

## Key Features

- **Encrypted Sealed Bidding:** All bids are encrypted, ensuring that no bidder can see others' offers until the auction concludes.
- **Homomorphic Maximum Bid Comparison:** The platform employs advanced techniques to compare the highest bids without decrypting them.
- **Privacy-Preserving Settlement Execution:** The final settlement is executed without revealing any bid details to outside entities.
- **Fairness Verification:** An in-built mechanism allows for verification of fairness in the bidding and settlement processes.

## Technology Stack

- **Zama's FHE SDK**: Main component for achieving secure and private computations.
- **Solidity**: For developing smart contracts.
- **Node.js**: For running JavaScript applications server-side.
- **Hardhat**: For Ethereum development, testing, and deployment.

## Directory Structure
DarkAuction/
├── contracts/
│   └── DarkAuction.sol
├── scripts/
│   ├── deploy.js
│   └── bid.js
├── test/
│   ├── auction.test.js
│   └── utils.test.js
├── package.json
└── hardhat.config.js

## Installation Guide

To get started with DarkAuction, ensure you have the following dependencies installed on your system:

1. [Node.js](https://nodejs.org/)
2. Hardhat or Foundry for Ethereum development.

Once you have the prerequisites, follow these steps:

1. Download the project files.
2. Navigate to the project directory in your terminal.
3. Run the command:bash
   npm install
   This will fetch the required Zama FHE libraries along with other dependencies.

**Please do not use `git clone` or any URLs to download the project.**

## Build & Run Guide

Once installed, you can compile the smart contracts and run the local development network by executing the following commands:

1. **Compile the smart contracts**:bash
   npx hardhat compile

2. **Run the tests**:bash
   npx hardhat test

3. **Deploy the contract to a network** (e.g., local, testnet):bash
   npx hardhat run scripts/deploy.js --network localhost

## Example Code Snippet

To showcase how the bidding works in DarkAuction, here’s an example of placing a bid using the auction contract:javascript
const { ethers } = require("hardhat");

async function placeBid(contractAddress, bidAmount, userPrivateKey) {
    const provider = new ethers.providers.JsonRpcProvider("http://localhost:8545");
    const wallet = new ethers.Wallet(userPrivateKey, provider);
    const auctionContract = new ethers.Contract(contractAddress, auctionABI, wallet);

    const bidTransaction = await auctionContract.placeBid(bidAmount, {
        gasLimit: ethers.utils.hexlify(100000) // Set a gas limit
    });

    await bidTransaction.wait();
    console.log(`Bid of ${bidAmount} placed successfully!`);
}

// Usage
placeBid("0xYourContractAddress", ethers.utils.parseEther("1.0"), "0xYourPrivateKey");

## Acknowledgements

Thank you to the **Zama team** for their pioneering work in the field of Fully Homomorphic Encryption and providing open-source tools that empower impactful, confidential blockchain applications like DarkAuction. Their technology makes it possible to revolutionize the NFT marketplace, ensuring privacy while enhancing user trust and engagement.