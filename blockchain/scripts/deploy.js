const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network = await hre.ethers.provider.getNetwork();

  console.log("=================================================");
  console.log("Deploying EWasteTracker smart contract");
  console.log("Deployer Address:", deployer.address);
  console.log("Network Name:    ", hre.network.name);
  console.log("Chain ID:        ", Number(network.chainId));
  console.log("=================================================");

  const EWasteTracker = await hre.ethers.getContractFactory("EWasteTracker");
  const contract = await EWasteTracker.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log("EWasteTracker successfully deployed to:", contractAddress);

  const deploymentInfo = {
    network: hre.network.name,
    chainId: Number(network.chainId),
    contractName: "EWasteTracker",
    contractAddress: contractAddress,
    deployerAddress: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  // 1. Save in blockchain/deployments/
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }
  const deploymentFile = path.join(deploymentsDir, `${hre.network.name}.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
  console.log("Saved deployment configuration to:", deploymentFile);

  // 2. Export to backend/src/config/ for backend consumption
  const backendConfigDir = path.join(__dirname, "..", "..", "backend", "src", "config");
  if (!fs.existsSync(backendConfigDir)) {
    fs.mkdirSync(backendConfigDir, { recursive: true });
  }
  const backendDeploymentFile = path.join(backendConfigDir, "blockchain-deployment.json");
  fs.writeFileSync(backendDeploymentFile, JSON.stringify(deploymentInfo, null, 2));

  // Also export ABI to backend
  const artifactPath = path.join(__dirname, "..", "artifacts", "contracts", "EWasteTracker.sol", "EWasteTracker.json");
  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
    const abiFile = path.join(backendConfigDir, "EWasteTracker.abi.json");
    fs.writeFileSync(abiFile, JSON.stringify(artifact.abi, null, 2));
    console.log("Exported contract ABI to:", abiFile);
  }

  console.log("=================================================");
  console.log("Deployment and configuration sync completed!");
  console.log("=================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
