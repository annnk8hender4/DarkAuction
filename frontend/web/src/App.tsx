import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface AuctionData {
  id: string;
  name: string;
  description: string;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified: boolean;
  decryptedValue: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [auctions, setAuctions] = useState<AuctionData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingAuction, setCreatingAuction] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newAuctionData, setNewAuctionData] = useState({ name: "", description: "", publicValue1: "", publicValue2: "" });
  const [selectedAuction, setSelectedAuction] = useState<AuctionData | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [stats, setStats] = useState({ total: 0, verified: 0, userCount: 0 });
  const [searchTerm, setSearchTerm] = useState("");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setAuctions([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const auctionsList: AuctionData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          auctionsList.push({
            id: businessId,
            name: businessData.name,
            description: businessData.description,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setAuctions(auctionsList);
      updateStats(auctionsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setAuctions([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStats = (list: AuctionData[]) => {
    const uniqueCreators = new Set(list.map(a => a.creator));
    setStats({
      total: list.length,
      verified: list.filter(a => a.isVerified).length,
      userCount: uniqueCreators.size
    });
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to create auctions" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization to complete" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createAuction = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingAuction(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating auction with Zama FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const encryptedValue = parseInt(newAuctionData.publicValue1) || 0;
      const businessId = `auction-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newAuctionData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newAuctionData.publicValue1) || 0,
        parseInt(newAuctionData.publicValue2) || 0,
        newAuctionData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Auction created successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addToHistory(`Created auction: ${newAuctionData.name}`);
      await loadData();
      setShowCreateModal(false);
      setNewAuctionData({ name: "", description: "", publicValue1: "", publicValue2: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingAuction(false); 
    }
  };

  const handleDecryptClick = async (auctionId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to decrypt data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(auctionId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        addToHistory(`Decrypted auction ${businessId}: ${storedValue}`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption on-chain..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted and verified successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addToHistory(`Decrypted and verified auction ${businessId}: ${clearValue}`);
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const addToHistory = (action: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setUserHistory(prev => [`${timestamp}: ${action}`, ...prev.slice(0, 9)]);
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
        addToHistory("Checked contract availability");
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredAuctions = auctions.filter(auction => 
    auction.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    auction.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Dark Auction House...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Dark Auction House</h1>
          <p>Opaque NFT Auctions with FHE</p>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailability} 
            className="check-btn"
          >
            Check Availability
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + New Auction
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content-container">
        <div className="dashboard-section">
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon">🏆</div>
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Total Auctions</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">🔐</div>
              <div className="stat-value">{stats.verified}</div>
              <div className="stat-label">Verified</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">👥</div>
              <div className="stat-value">{stats.userCount}</div>
              <div className="stat-label">Users</div>
            </div>
          </div>
          
          <div className="info-panel">
            <h3>About Dark Auction House</h3>
            <p>This platform leverages Fully Homomorphic Encryption (FHE) to enable completely private auctions. Bid amounts remain encrypted until the auction ends, ensuring maximum privacy and fairness.</p>
            <div className="fhe-flow">
              <div className="flow-step">
                <div className="step-icon">1</div>
                <div className="step-content">
                  <h4>Encrypted Sealed Bids</h4>
                  <p>Bids are encrypted using Zama FHE before submission 🔐</p>
                </div>
              </div>
              <div className="flow-step">
                <div className="step-icon">2</div>
                <div className="step-content">
                  <h4>Homomorphic Comparison</h4>
                  <p>Encrypted bids compared without decryption</p>
                </div>
              </div>
              <div className="flow-step">
                <div className="step-icon">3</div>
                <div className="step-content">
                  <h4>Private Settlement</h4>
                  <p>Only winning bid revealed after auction ends</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="auctions-section">
          <div className="section-header">
            <h2>Active Auctions</h2>
            <div className="header-actions">
              <input 
                type="text" 
                placeholder="Search auctions..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          <div className="auctions-list">
            {filteredAuctions.length === 0 ? (
              <div className="no-auctions">
                <p>No auctions found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                  title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
                >
                  {!isConnected ? "Connect Wallet to Create" : "Create First Auction"}
                </button>
              </div>
            ) : filteredAuctions.map((auction, index) => (
              <div 
                className={`auction-item ${selectedAuction?.id === auction.id ? "selected" : ""} ${auction.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedAuction(auction)}
              >
                <div className="auction-title">{auction.name}</div>
                <div className="auction-description">{auction.description}</div>
                <div className="auction-meta">
                  <span>Public Value 1: {auction.publicValue1}</span>
                  <span>Created: {new Date(auction.timestamp * 1000).toLocaleDateString()}</span>
                </div>
                <div className="auction-status">
                  Status: {auction.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                  {auction.isVerified && auction.decryptedValue && (
                    <span className="verified-amount">Value: {auction.decryptedValue}</span>
                  )}
                </div>
                <div className="auction-creator">Creator: {auction.creator.substring(0, 6)}...{auction.creator.substring(38)}</div>
              </div>
            ))}
          </div>
        </div>
        
        <div className="history-section">
          <h3>User History</h3>
          <div className="history-list">
            {userHistory.length === 0 ? (
              <p>No history yet</p>
            ) : (
              userHistory.map((item, index) => (
                <div className="history-item" key={index}>{item}</div>
              ))
            )}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>New Opaque Auction</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Bid value will be encrypted with Zama FHE 🔐 (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Auction Name *</label>
                <input 
                  type="text" 
                  name="name" 
                  value={newAuctionData.name} 
                  onChange={(e) => setNewAuctionData({...newAuctionData, name: e.target.value})} 
                  placeholder="Enter auction name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <input 
                  type="text" 
                  name="description" 
                  value={newAuctionData.description} 
                  onChange={(e) => setNewAuctionData({...newAuctionData, description: e.target.value})} 
                  placeholder="Enter description..." 
                />
              </div>
              
              <div className="form-group">
                <label>Encrypted Value (Integer only) *</label>
                <input 
                  type="number" 
                  name="publicValue1" 
                  value={newAuctionData.publicValue1} 
                  onChange={(e) => setNewAuctionData({...newAuctionData, publicValue1: e.target.value})} 
                  placeholder="Enter encrypted value..." 
                  step="1"
                  min="0"
                />
                <div className="data-type-label">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Public Value 2 *</label>
                <input 
                  type="number" 
                  min="0" 
                  name="publicValue2" 
                  value={newAuctionData.publicValue2} 
                  onChange={(e) => setNewAuctionData({...newAuctionData, publicValue2: e.target.value})} 
                  placeholder="Enter public value..." 
                />
                <div className="data-type-label">Public Data</div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createAuction} 
                disabled={creatingAuction || isEncrypting || !newAuctionData.name || !newAuctionData.publicValue1 || !newAuctionData.publicValue2} 
                className="submit-btn"
              >
                {creatingAuction || isEncrypting ? "Encrypting and Creating..." : "Create Auction"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedAuction && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Auction Details</h2>
              <button onClick={() => {
                setSelectedAuction(null);
                setDecryptedValue(null);
              }} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="auction-info">
                <div className="info-item">
                  <span>Name:</span>
                  <strong>{selectedAuction.name}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedAuction.creator.substring(0, 6)}...{selectedAuction.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Date Created:</span>
                  <strong>{new Date(selectedAuction.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Public Value 1:</span>
                  <strong>{selectedAuction.publicValue1}</strong>
                </div>
                <div className="info-item">
                  <span>Public Value 2:</span>
                  <strong>{selectedAuction.publicValue2}</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Bid Data</h3>
                
                <div className="data-row">
                  <div className="data-label">Encrypted Value:</div>
                  <div className="data-value">
                    {selectedAuction.isVerified && selectedAuction.decryptedValue ? 
                      `${selectedAuction.decryptedValue} (On-chain Verified)` : 
                      decryptedValue !== null ? 
                      `${decryptedValue} (Locally Decrypted)` : 
                      "🔒 FHE Encrypted Integer"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      🔐 Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      ⏳ Initializing...
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${(selectedAuction.isVerified || decryptedValue !== null) ? 'decrypted' : ''}`}
                      onClick={async () => {
                        if (selectedAuction.isVerified || decryptedValue !== null) {
                          setDecryptedValue(null);
                        } else {
                          const value = await handleDecryptClick(selectedAuction.id);
                          if (value !== null) setDecryptedValue(value);
                        }
                      }} 
                      disabled={isDecrypting || fheIsDecrypting}
                    >
                      {isDecrypting || fheIsDecrypting ? (
                        "🔓 Verifying..."
                      ) : selectedAuction.isVerified ? (
                        "✅ Verified"
                      ) : decryptedValue !== null ? (
                        "🔄 Re-verify"
                      ) : (
                        "🔓 Verify Decryption"
                      )}
                    </button>
                  )}
                </div>
                
                <div className="fhe-info">
                  <div className="fhe-icon">🔐</div>
                  <div>
                    <strong>FHE 🔐 Self-Relaying Decryption</strong>
                    <p>Data is encrypted on-chain. Click "Verify Decryption" to perform offline decryption and on-chain verification using FHE.checkSignatures.</p>
                  </div>
                </div>
              </div>
              
              <div className="chart-section">
                <h3>Bid Analysis</h3>
                <div className="chart-container">
                  <div className="chart-bar" style={{ width: `${Math.min(100, selectedAuction.publicValue1 * 10)}%` }}>
                    <span>Public Value 1: {selectedAuction.publicValue1}</span>
                  </div>
                  <div className="chart-bar" style={{ width: `${Math.min(100, selectedAuction.publicValue2 * 10)}%` }}>
                    <span>Public Value 2: {selectedAuction.publicValue2}</span>
                  </div>
                  {decryptedValue !== null && (
                    <div className="chart-bar encrypted" style={{ width: `${Math.min(100, decryptedValue)}%` }}>
                      <span>Decrypted Value: {decryptedValue}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => {
                setSelectedAuction(null);
                setDecryptedValue(null);
              }} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;